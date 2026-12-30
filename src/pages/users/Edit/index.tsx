import { Button, Space, Col, Row, Form } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import type { ValidateErrorEntity } from 'rc-field-form/lib/interface';
import { useAdminFeedback } from '../../../hooks/useAdminFeedback';
import { Card } from '../../../components/Card';
import { ManagedEntityStatus } from '../../../components/EntityStatusCard';
import { MuiFormField } from '../../../components/mui/MuiFormField';
import {
    ConsultantPersonalFields,
    ConsultantSettingsFields,
    type ConsultantFieldName,
} from '../../../components/ConsultantFields';
import { OrisoMuiThemeProvider } from '../../../theme/OrisoMuiThemeProvider';
import profileStyles from '../accountProfile.module.scss';
import { Page } from '../../../components/Page';
import { MuiSelectField, Option } from '../../../components/mui/MuiSelectField';
import { PermissionAction } from '../../../enums/PermissionAction';
import { Resource } from '../../../enums/Resource';
import { TypeOfUser } from '../../../enums/TypeOfUser';
import { useAddOrUpdateConsultantOrAdmin } from '../../../hooks/useAddOrUpdateConsultantOrAgencyAdmin';
import { useAgenciesData } from '../../../hooks/useAgencysData';
import { useConsultantsOrAdminsData } from '../../../hooks/useConsultantsOrAdminsData';
import { useUserPermissions } from '../../../hooks/useUserPermission';
import { convertToOptions } from '../../../utils/convertToOptions';
import { decodeUsername } from '../../../utils/encryptionHelpers';
import styles from './styles.module.scss';
import { useUserRoles } from '../../../hooks/useUserRoles.hook';
import {
    AdminContactEmailField,
    CONTACT_EMAIL_FIELD,
    CONTACT_ROLES_FIELD,
    ContactPersonForSection,
} from '../AdminContact';
import { centresForAdmin, refreshedRoles } from '../AdminContact/contactRolesModel';
import { useContactRoleSaver } from '../AdminContact/useContactRoleSaver';
import { useAgencyContactPairs } from '../../../hooks/useContactPerson';
import { contactEmailForSave } from '../../../utils/contactEmailForSave';
import { ADMIN_REMARKS_ROLES } from '../../../utils/adminRemarksRoles';
import { parseUserAuthInfo } from '../../../utils/parseUserAuthInfo';
import { searchTenantData } from '../../../api/tenant/searchTenantData';
import { getSingleTenantData } from '../../../api/tenant/getSingleTenantData';
import { showServerFieldError } from '../../../utils/showServerFieldError';
import { createUserSaveErrorHandler } from '../../../utils/userSaveErrorHandler';
import { CounselorData } from '../../../types/counselor';
import { useTenantTopics } from '../../../hooks/useTenantTopics';
import { useCounselorById } from '../../../hooks/useCounselorById';
import { GrantConsultantIdentityModal } from '../../../components/GrantConsultantIdentityModal';
import { CreateAgencyModal } from '../../../components/CreateAgencyModal';
import { resolveAgencyTenantId } from '../../../api/agency/addAgencyData';
import { isActiveDeleteDate } from '../../../utils/deleteDate';
import { canGrantConsultantIdentity } from '../../../utils/canGrantConsultantIdentity';
import { pictureWriteErrorKey, uploadConsultantPicture } from '../../../api/counselor/consultantPicture';
import { ConsultantPictureControl } from './ConsultantPictureControl';
import routePathNames, { appURL } from '../../../appConfig';
import { CopyLinkRow } from '../../../components/DpaForwardDialog/CopyLinkRow';
import { buildPublicContactLinkUrl, isValidPublicSlug, PUBLIC_SLUG_MAX_LENGTH } from '../../../utils/publicContactLink';
import { ADD_TOPICS_ERRORS, addTopicsToAgency } from '../../../api/agency/addTopicsToAgency';
import {
    CHANGE_TENANT_ERRORS,
    ChangeConsultantTenantError,
    changeConsultantTenant,
    type ChangeConsultantTenantResult,
    type ChangeTenantErrorCode,
} from '../../../api/counselor/changeConsultantTenant';
import { AGENCY_CONSULTANTS_KEY } from '../../../hooks/useAgencyConsultants';
import { useAppConfigContext } from '../../../context/useAppConfig';
import { AccessDenied } from '../../ErrorPages/AccessDenied';
import { CentreTopicPickers } from './CentreTopicPickers';
import { ChangeTraegerDialog } from './ChangeTraegerDialog';
import { TopicsLostByMoveDialog } from './TopicsLostByMoveDialog';
import { useSupervisionPrivacyConfirm } from '../../../components/SupervisionPrivacyConfirm';
import {
    buildTopicsPayload,
    centreLabel,
    centreTopicOptions,
    findCentre,
    findTopicsLostByMove,
    idOf,
    initialTopicsByCentre,
    notOfferedAt,
    topicsCarriedByMove,
    topicsChanged,
    topicsMissingFromFlatList,
    TopicsByCentre,
    TopicsLostByMove,
} from './topicsByCentre';
import { HintText } from '../../../components/HintText';
import { reportFailedSubmit } from '../../../utils/failedSubmitFeedback';

/**
 * antd prefixes every bound control id with the form name, and
 * `focusFirstInvalidField` resolves that same id. Keep them in lockstep.
 */
const FORM_NAME = 'consultantOrAdmin';

/**
 * The standing-supervisor picker needs every eligible colleague in one list, so it reads the
 * consultant search in a single page rather than paginating a dropdown. Bounded on purpose:
 * far above any realistic tenant, far below "fetch the world".
 */
const SUPERVISOR_CANDIDATE_PAGE_SIZE = 1000;

/**
 * A standing supervisor has to be an account that can still work. Read the raw fields rather than
 * `resolveDisplayStatus`: that helper answers "what badge does the user table show", and it
 * returns ABSENT before it ever looks at whether the account is disabled — so a colleague who is
 * both absent AND disabled would read as merely absent and slip through.
 *
 * Absence alone stays assignable on purpose. It is temporary, and ADR-008 is explicit that
 * supervision simply lapses while the supervisor is away rather than blocking anything.
 */
const isAssignableSupervisor = (candidate: CounselorData): boolean =>
    candidate.active !== false && candidate.status !== 'INACTIVE' && candidate.status !== 'IN_DELETION';

/**
 * The counsellor profile (#994/#996/#1046). An agency admin has none of it —
 * the record does not carry these columns — so this whole group drops out when
 * the form is editing an admin rather than a consultant.
 */
const CONSULTANT_ONLY_PROFILE_FIELDS: ConsultantFieldName[] = [
    'displayName',
    'internalDisplayName',
    'avatar',
    'salutation',
    'position',
    'title',
    'adminRemarks',
];

/**
 * Temporarily hidden on THIS screen: absence is driven from the counsellor's own profile, and
 * group chats wait on the GroupChatV2 flag. The quick-create dialog offers both.
 */
const PAGE_SETTINGS_EXCLUSIONS: ConsultantFieldName[] = ['absent', 'isGroupchatConsultant'];

/** The agency picker's label, also what the dialog calls each centre. */
const AGENCY_LABEL_FIELDS: Array<'postcode' | 'name' | 'city'> = ['postcode', 'name', 'city'];

/** A Träger move waiting for, or past, the admin's confirmation (Admin#1216). */
interface TenantMove {
    step: 'confirm' | 'saving' | 'done';
    tenantId: string;
    centreIds: string[];
    /** Undefined when the admin was shown no topic picker. */
    topicIds?: string[];
    /** Names as they were when the admin pressed Save; the refetch after the move must not change them. */
    consultantName: string;
    fromTraeger: string;
    toTraeger: string;
    centres: string[];
    error?: ChangeTenantErrorCode;
    result?: ChangeConsultantTenantResult;
}

type UserEditFormProps = {
    id: string;
    typeOfUsers: TypeOfUser.Consultants | TypeOfUser.AgencyAdmins;
    can: ReturnType<typeof useUserPermissions>['can'];
};

const UserEditForm = ({ id, typeOfUsers, can }: UserEditFormProps) => {
    const { message } = useAdminFeedback();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [form] = Form.useForm();
    const { t } = useTranslation();
    const { settings: appSettings } = useAppConfigContext();
    const { isSuperAdmin, hasRole } = useUserRoles();
    // The gate itself lives in one place, because the quick-create dialog asks the same
    // question — see `ADMIN_REMARKS_ROLES`.
    const canManageAdminRemarks = hasRole(ADMIN_REMARKS_ROLES);

    const isEditing = id !== 'add';
    const isConsultantForm = typeOfUsers === TypeOfUser.Consultants;
    const { data: consultantsResponse, isLoading: isLoadingConsultants } = useConsultantsOrAdminsData({
        search: id,
        typeOfUser: typeOfUsers,
        enabled: isEditing && !!id,
    });
    const { data: agenciesData, isLoading } = useAgenciesData({ pageSize: 10000 });
    const { data: topics, isLoading: isLoadingTopics } = useTenantTopics(true);
    const { data: consultantById, isLoading: isLoadingConsultantById } = useCounselorById({
        id: isEditing && isConsultantForm ? id : undefined,
    });
    const singleData = consultantsResponse?.data.find((c) => c.id === id);
    // #1534 "Ansprechperson für": the stored pair of every centre of this agency admin.
    const showContactRoles = isEditing && !isConsultantForm;
    const contactRoleAgencies = useMemo(
        () =>
            showContactRoles
                ? (singleData?.agencies ?? []).map((agency) => ({
                      id: Number(agency.id),
                      name: agency.name,
                  }))
                : [],
        [showContactRoles, singleData?.agencies],
    );
    const {
        pairs: contactPairs,
        failedIds: contactPairFailedIds,
        retryFailed: retryContactPairs,
        isLoading: contactPairsLoading,
    } = useAgencyContactPairs(contactRoleAgencies, { enabled: showContactRoles });
    const contactRoleFailedCentres = useMemo(
        () =>
            contactRoleAgencies
                .filter((agency) => contactPairFailedIds.includes(agency.id))
                .map((agency) => agency.name || `#${agency.id}`),
        [contactRoleAgencies, contactPairFailedIds],
    );
    const contactRoleCentres = useMemo(
        () => (showContactRoles && id ? centresForAdmin(contactRoleAgencies, contactPairs, id) : []),
        [showContactRoles, id, contactRoleAgencies, contactPairs],
    );
    /**
     * ADR-008 "Supervision (auto-assigned)": an agency admin points a counsellor at one standing
     * supervisor, who is then attached read-only to every case that counsellor accepts. Editing
     * only — `CreateConsultantDTO` carries no such field, the counsellor must exist first.
     */
    const showStandingSupervisor = isConsultantForm && isEditing;
    const {
        data: supervisorCandidatesResponse,
        isLoading: isLoadingSupervisorCandidates,
        isError: supervisorCandidatesFailed,
    } = useConsultantsOrAdminsData({
        typeOfUser: TypeOfUser.Consultants,
        pageSize: SUPERVISOR_CANDIDATE_PAGE_SIZE,
        enabled: showStandingSupervisor,
        // Without this the search resolves to an empty list on a 500, so "nobody is eligible"
        // would be indistinguishable from "the API is down" — the admin would be told there is
        // nobody to pick while the outage stays invisible.
        rethrowOnFailure: true,
    });
    const showGrantConsultantIdentity = canGrantConsultantIdentity(isEditing, typeOfUsers, singleData);
    const [isReadOnly, setReadOnly] = useState(isEditing);
    const [submitted] = useState(false);
    // Create mode: the photo chosen before the account exists, stored right after the POST.
    const [selectedPicture, setSelectedPicture] = useState<File | null>(null);
    const [storingNewPicture, setStoringNewPicture] = useState(false);
    const [tenantsData, setTenantsData] = useState([]);
    const [userTenantId, setUserTenantId] = useState<number>(0);
    const [filteredAgencies, setFilteredAgencies] = useState([]);
    const selectedTenant = Form.useWatch('tenantId', form);
    const selectedAgencies = Form.useWatch('agencies', form) || [];
    const publicSlug = Form.useWatch('publicSlug', form);
    const pendingPublicSlug = Form.useWatch('pendingPublicSlug', form);
    const publicSlugStatus = Form.useWatch('publicSlugStatus', form);
    const pickedByCentre: TopicsByCentre | undefined = Form.useWatch('topicsByAgency', form);
    const prevAgencyIdsRef = useRef<string[] | null>(null);
    /** Centres and their topics as loaded; a move away from them is checked against this. */
    const initialCentresRef = useRef<{ ids: string[]; byCentre: Record<string, Option[]> } | null>(null);
    /** Topics each centre's picker has held. Code only adds topics, so one gone now was removed by hand. */
    const heldByPickerRef = useRef<Record<string, Set<string>>>({});
    const [pendingMove, setPendingMove] = useState<{ data: any; lost: TopicsLostByMove } | null>(null);
    const [addingTopics, setAddingTopics] = useState(false);
    const [tenantMove, setTenantMove] = useState<TenantMove | null>(null);
    /**
     * Whether the ADMIN changed the standing supervisor, as opposed to us syncing it from a
     * refetch. antd's `isFieldTouched` cannot tell the two apart — `setFieldsValue` marks the
     * field touched too — and conflating them is what makes an unrelated save start writing a
     * value nobody chose. `onValuesChange` fires only for user-driven changes, so this ref is the
     * honest signal.
     */
    const supervisorPickedByAdminRef = useRef(false);
    const confirmSupervision = useSupervisionPrivacyConfirm();
    /**
     * Read the standing supervisor from the single-consultant record, not from the list row.
     * The form's list comes from `/service/users/consultants/search`, which leaves
     * `assignedSupervisorId` null; only `GET /useradmin/consultants/{id}` fills it. Sourcing it
     * from the list row would make a saved assignment look forgotten after every reload. Same
     * `consultantById` first, list row second order the public-slug fields already use.
     */
    const storedSupervisorId = consultantById?.assignedSupervisorId ?? singleData?.assignedSupervisorId;
    const editedTenantId = consultantById?.tenantId ?? singleData?.tenantId;
    /**
     * Admin#1216: only a platform admin may move a counsellor to another Träger. Everyone else
     * (Träger admins, and the admin forms) sees the field read-only once it is set.
     */
    const canChangeTraeger = isSuperAdmin && isEditing && isConsultantForm;
    const traegerChosen =
        canChangeTraeger &&
        !!selectedTenant &&
        editedTenantId != null &&
        String(selectedTenant) !== String(editedTenantId);
    /**
     * Only the single-consultant record carries the current assignment, so without it we do not
     * know what is stored. Writing the field then would send '' on any unrelated edit and silently
     * clear a supervisor the admin never touched, so the field is read-only and stays out of the
     * payload until that record is available.
     */
    const canWriteStandingSupervisor = showStandingSupervisor && !!consultantById;
    const supervisorOptions = useMemo(() => {
        const candidates = supervisorCandidatesResponse?.data || [];
        // The backend rejects a target that is not itself a supervisor, or the counsellor
        // themselves — so never offer either.
        // A platform admin's consultant search spans tenants, so `isSupervisor` alone would offer
        // colleagues from a foreign tenant. The backend does not reject that today — it stores the
        // assignment and the attach then fails silently at accept time, which looks configured but
        // never supervises anything. Scope the list when we know the edited consultant's tenant;
        // for tenant-scoped admins the search is already narrowed, so an unknown tenant is left
        // unfiltered rather than emptying the list.
        const eligible = candidates.filter(
            (candidate) =>
                candidate.isSupervisor &&
                candidate.id !== id &&
                // A disabled or pending-deletion colleague keeps the capability flag but cannot
                // take on oversight. Offering them yields an assignment that supervises nothing.
                isAssignableSupervisor(candidate) &&
                (editedTenantId === undefined || String(candidate.tenantId) === String(editedTenantId)),
        );
        const options = convertToOptions(eligible, ['firstname', 'lastname'], 'id');

        if (!storedSupervisorId || options.some(({ value }) => value === storedSupervisorId)) {
            return options;
        }
        // The stored supervisor no longer qualifies (capability withdrawn, account disabled or on
        // its way out). Keep it VISIBLE so the admin sees the stale assignment and can correct it
        // instead of it silently disappearing — but not selectable, or they could switch away and
        // pick it straight back, storing an assignment that supervises nothing.
        const stored = candidates.find((candidate) => candidate.id === storedSupervisorId);
        return [
            ...options,
            {
                label: stored ? `${stored.firstname} ${stored.lastname}` : storedSupervisorId,
                value: storedSupervisorId,
                disabled: true,
            },
        ];
    }, [supervisorCandidatesResponse, id, storedSupervisorId, editedTenantId]);

    /**
     * The candidate list is one page deep. A tenant with more consultants than that would silently
     * hide eligible supervisors on later pages, so say it rather than presenting a short list as
     * if it were complete. Proper server-side search is the real answer and is out of scope here.
     */
    const supervisorCandidatesTruncated = (supervisorCandidatesResponse?.total ?? 0) > SUPERVISOR_CANDIDATE_PAGE_SIZE;

    /**
     * Ordered by what actually blocks the admin. Anything that LOCKS the field outranks a note
     * about the list being incomplete: telling someone the search is capped, while the real reason
     * they cannot edit is that the stored value could not be read, sends them looking in the wrong
     * place entirely.
     */
    const standingSupervisorHelpKey = (() => {
        if (supervisorCandidatesFailed) {
            return 'counselor.assignedSupervisor.loadFailed';
        }
        if (!canWriteStandingSupervisor) {
            return 'counselor.assignedSupervisor.detailsUnavailable';
        }
        if (supervisorCandidatesTruncated) {
            return 'counselor.assignedSupervisor.truncated';
        }
        if (supervisorOptions.length > 0) {
            return 'counselor.assignedSupervisor.hint';
        }
        // A counsellor cannot supervise themselves. When they are the only one with the capability,
        // say so: "nobody has been enabled" reads as if saving the capability had failed.
        const editedIsOnlySupervisor = (supervisorCandidatesResponse?.data || []).some(
            (candidate) => candidate.id === id && candidate.isSupervisor,
        );
        return editedIsOnlySupervisor
            ? 'counselor.assignedSupervisor.onlySelf'
            : 'counselor.assignedSupervisor.noCandidates';
    })();

    const hasSelectedAgencies = selectedAgencies.length > 0;
    // An empty tenant list (all inactive, or the request failed) must not hide topics the counsellor holds.
    const holdsStoredTopics =
        (consultantById?.topics?.length ?? 0) > 0 ||
        (consultantById?.topicsByAgency ?? []).some(({ topicIds }) => (topicIds?.length ?? 0) > 0);
    const showTopicPickers = isConsultantForm && hasSelectedAgencies && (topics?.length > 0 || holdsStoredTopics);
    // An older UserService rejects unknown fields, so only send what it announced.
    const serverStoresTopicsPerCentre = Array.isArray(consultantById?.topicsByAgency);
    /** Names for topics a centre no longer lists, so their chips stay readable. */
    const topicName = useCallback(
        (topicId: string) =>
            [...(topics ?? []), ...(consultantById?.topics ?? [])].find(
                (topic) => String(topic?.id) === String(topicId),
            )?.name,
        [topics, consultantById],
    );
    /** Centres whose picked topics include one the centre no longer offers. */
    const centresWithDroppedTopics = useCallback(
        (centreIds: string[], byCentre: TopicsByCentre) =>
            centreIds.filter(
                (centreId) => notOfferedAt(findCentre(filteredAgencies, centreId), byCentre[centreId]).length,
            ),
        [filteredAgencies],
    );
    /**
     * Without per-centre topics (older UserService, and every create) the union is stored at each
     * centre offering a topic. Refuses a selection that would come back different, and says where.
     */
    const refuseFlatListMismatch = useCallback(
        (centreIds: string[], byCentre: TopicsByCentre, alwaysSentFlat = false) => {
            const initial = initialCentresRef.current;
            if (
                !isConsultantForm ||
                (!alwaysSentFlat &&
                    (serverStoresTopicsPerCentre ||
                        (isEditing && (!initial || !topicsChanged(initial, centreIds, byCentre)))))
            ) {
                return false;
            }
            const missing = topicsMissingFromFlatList(centreIds, byCentre, filteredAgencies);
            form.setFields(
                centreIds.map((centreId) => ({
                    name: ['topicsByAgency', centreId],
                    errors: missing[centreId]
                        ? [
                              t('counselor.topicsAtAgency.flatListOnly', {
                                  topics: missing[centreId].map(({ label }) => label).join(', '),
                              }),
                          ]
                        : [],
                })),
            );
            const blocked = centreIds.filter((centreId) => missing[centreId]);
            if (blocked.length > 0) form.scrollToField(['topicsByAgency', blocked[0]], { focus: true });
            return blocked.length > 0;
        },
        [isConsultantForm, serverStoresTopicsPerCentre, isEditing, filteredAgencies, form, t],
    );

    useEffect(() => {
        const { tenantId = 0 } = parseUserAuthInfo();
        setUserTenantId(tenantId);

        if (isSuperAdmin) {
            searchTenantData({ perPage: 1000 }).then(({ data }) => setTenantsData(data));
        } else if (tenantId > 0) {
            getSingleTenantData(tenantId).then((data) => {
                setTenantsData([data]);
                form.setFieldsValue({ tenantId: tenantId.toString() });
            });
        }
    }, []);

    useEffect(() => {
        const filterAgenciesByTenantId = ({ data = [], tenantId }) => {
            if (!tenantId) return [];
            return data?.filter(
                ({ deleteDate, tenantId: agencyTenantId }) =>
                    isActiveDeleteDate(deleteDate) && agencyTenantId === parseInt(tenantId, 10),
            );
        };

        setFilteredAgencies(filterAgenciesByTenantId({ data: agenciesData?.data, tenantId: selectedTenant }));
    }, [agenciesData, selectedTenant]);

    useEffect(() => {
        if (isEditing) return;
        form.setFieldValue('agencies', []);
        form.setFieldValue('topicsByAgency', {});
        heldByPickerRef.current = {};
        prevAgencyIdsRef.current = [];
    }, [selectedTenant, isEditing]);

    useEffect(() => {
        Object.entries(pickedByCentre ?? {}).forEach(([centreId, picked]) => {
            const held = heldByPickerRef.current[centreId] ?? new Set<string>();
            (picked ?? []).forEach((entry) => held.add(idOf(entry)));
            heldByPickerRef.current[centreId] = held;
        });
    }, [pickedByCentre]);

    useEffect(() => {
        if (!isConsultantForm || !hasSelectedAgencies) {
            prevAgencyIdsRef.current = hasSelectedAgencies ? prevAgencyIdsRef.current : [];
            return;
        }

        const currentAgencyIds = selectedAgencies.map(({ value }) => String(value));

        if (prevAgencyIdsRef.current === null && isEditing) {
            prevAgencyIdsRef.current = currentAgencyIds;
            return;
        }

        const previousAgencyIds = prevAgencyIdsRef.current || [];
        const newlyAddedAgencyIds = currentAgencyIds.filter((agencyId) => !previousAgencyIds.includes(agencyId));
        const centresChanged =
            newlyAddedAgencyIds.length > 0 ||
            previousAgencyIds.some((agencyId) => !currentAgencyIds.includes(agencyId));
        prevAgencyIdsRef.current = currentAgencyIds;

        // A new centre starts empty; a centre with a single topic has nothing to choose, unless the
        // pickers are hidden: a topic the admin cannot see must not be saved. A centre added again
        // keeps the selection it had when removed (the form keeps it).
        newlyAddedAgencyIds
            .filter((agencyId) => form.getFieldValue(['topicsByAgency', agencyId]) === undefined)
            .forEach((agencyId) => {
                const offered = centreTopicOptions(filteredAgencies.find((agency) => String(agency.id) === agencyId));
                form.setFieldValue(
                    ['topicsByAgency', agencyId],
                    showTopicPickers && offered.length === 1 ? offered : [],
                );
            });

        // A move pre-selects the held topics the new centre offers (#1264). Only when the centres
        // change: a refetch must not pick a topic behind the admin's back.
        const initial = initialCentresRef.current;
        if (!initial || !centresChanged) {
            return;
        }
        const byCentre: TopicsByCentre = form.getFieldValue('topicsByAgency') ?? {};
        const carried = topicsCarriedByMove({
            initialCentreIds: initial.ids,
            centreIds: currentAgencyIds,
            byCentre,
            heldByPicker: heldByPickerRef.current,
            centres: filteredAgencies,
        });
        Object.entries(carried).forEach(([agencyId, carriedTopics]) =>
            form.setFieldValue(['topicsByAgency', agencyId], [...(byCentre[agencyId] ?? []), ...carriedTopics]),
        );
    }, [selectedAgencies, filteredAgencies, isConsultantForm, hasSelectedAgencies, isEditing, form, showTopicPickers]);

    useEffect(() => {
        // The assigned centres come from the search row; a cached detail record can arrive first.
        if (!isEditing || !isConsultantForm || !consultantById || !singleData || initialCentresRef.current) {
            return;
        }
        const centreIds = (singleData.agencies || []).map(({ id: agencyId }) => String(agencyId));
        // A centre missing from the list has unknown topics: stay uninitialised, save keeps what is stored.
        if (!centreIds.every((centreId) => findCentre(filteredAgencies, centreId))) {
            return;
        }

        const byCentre = initialTopicsByCentre(centreIds, filteredAgencies, consultantById, topicName);
        initialCentresRef.current = { ids: centreIds, byCentre };
        form.setFieldsValue({ topicsByAgency: byCentre });
    }, [consultantById, singleData, filteredAgencies, isEditing, isConsultantForm, form, topicName]);

    // Personal-info fields (#994) are only served by the get-by-id endpoint, not by the
    // search result the rest of the form prefills from.
    useEffect(() => {
        if (!isEditing || !isConsultantForm || !consultantById) {
            return;
        }

        form.setFieldsValue({
            displayName: consultantById.displayName || '',
            internalDisplayName: consultantById.internalDisplayName || '',
            salutation: consultantById.salutation || undefined,
            position: consultantById.position || '',
            title: consultantById.title || '',
            // #1046: both stay undefined for a consultant who never chose, so an
            // untouched form omits them and the backend keeps whatever it has.
            avatarKind: consultantById.avatarKind || undefined,
            avatarId: consultantById.avatarId || undefined,
            ...(canManageAdminRemarks ? { adminRemarks: consultantById.adminRemarks || '' } : {}),
            // The standing supervisor comes from the same record and belongs in the same sync.
            // antd applies `initialValues` once, at mount, and this query is invalidated on every
            // save — so without this the selector would keep showing what the form mounted with
            // while the backend already held another. Never over a field the admin has touched:
            // their edit beats a background refetch.
            ...(supervisorPickedByAdminRef.current
                ? {}
                : { assignedSupervisorId: consultantById.assignedSupervisorId || undefined }),
        });
    }, [consultantById, isEditing, isConsultantForm, canManageAdminRemarks, form]);

    const { mutate } = useAddOrUpdateConsultantOrAdmin({
        id: isEditing ? id : null,
        typeOfUser: typeOfUsers,
        onSuccess: async (response) => {
            const createdId = (response as { id?: string } | undefined)?.id;
            if (!isEditing && isConsultantForm && selectedPicture && createdId) {
                // The account exists now. A refused photo must not undo that: open the new
                // consultant instead, where the photo can be added again on its own.
                setStoringNewPicture(true);
                try {
                    await uploadConsultantPicture(createdId, selectedPicture);
                } catch (error) {
                    const scanUnavailable =
                        (await pictureWriteErrorKey(error)) === 'counselor.picture.error.scanUnavailable';
                    message.warning({
                        content: t(
                            scanUnavailable
                                ? 'message.counselor.picture.partialCreateScanUnavailable'
                                : 'message.counselor.picture.partialCreate',
                        ),
                        duration: 8,
                    });
                    navigate(`/admin/users/${typeOfUsers}/${createdId}`);
                    return;
                } finally {
                    setStoringNewPicture(false);
                }
            }
            const messagePrefix = isConsultantForm ? 'counselor' : 'agencyAdmin';
            message.success({
                content: t(`message.${messagePrefix}.${isEditing ? 'update' : 'add'}`),
                duration: 3,
            });

            if (!isEditing && (response as { agencyAssignmentFailed?: boolean })?.agencyAssignmentFailed) {
                message.warning({
                    content: t('message.agencyAdmin.agencyAssignmentFailed'),
                });
            }

            navigate(`/admin/users/${typeOfUsers}`);
        },
        onError: createUserSaveErrorHandler({
            t,
            notifyError: (content) => message.error({ content }),
            showFieldError: (field, content) => showServerFieldError(form, field, content, t, { formName: FORM_NAME }),
            canReassignExistingEmail:
                can(PermissionAction.Delete, Resource.Consultant) && typeOfUsers === TypeOfUser.Consultants,
            onAccountCreatedWithoutMail: (content) => {
                message.warning({ content });
                navigate(`/admin/users/${typeOfUsers}`);
            },
        }),
    });

    /**
     * #1534: centres whose role the admin changed. Kept outside the form: when a centre's pair
     * fails to reload its row unmounts, and an unmounted field reads as untouched and drops out
     * of the submitted values, so the form alone would forget the edit.
     */
    const contactRolesEditedRef = useRef<Set<string>>(new Set());
    const contactRoleChangedByAdmin = useCallback(
        (agencyId: string) => contactRolesEditedRef.current.has(agencyId),
        [],
    );

    // The pairs load after the form mounted and may reload; refresh every row the admin has not
    // changed. A programmatic fill does not mark a row as touched, so later reloads still apply.
    useEffect(() => {
        if (contactRoleCentres.length === 0) return;
        form.setFieldValue(
            CONTACT_ROLES_FIELD,
            refreshedRoles(form.getFieldValue(CONTACT_ROLES_FIELD), contactRoleCentres, contactRoleChangedByAdmin),
        );
    }, [contactRoleCentres, form, contactRoleChangedByAdmin]);

    /** #1534: the role PUTs run before the admin save, which navigates away on success. */
    const onContactRolePlanErrors = useCallback(
        (errors: Array<{ agencyId: number; errorKey: string }>) =>
            form.setFields(
                errors.map(({ agencyId, errorKey }) => ({
                    name: [CONTACT_ROLES_FIELD, String(agencyId)],
                    errors: [t(errorKey)],
                })),
            ),
        [form, t],
    );
    // Stop here: the admin save would navigate away and the unsaved role would be lost.
    const onContactRoleSaveFailed = useCallback(
        (centreNames: string[]) =>
            message.warning({
                content: t('admin.contactPersonFor.saveFailedFor', { centres: centreNames.join(', ') }),
            }),
        [message, t],
    );
    const contactRoleCentreName = useCallback(
        (agencyId: number) =>
            contactRoleAgencies.find((agency) => Number(agency.id) === agencyId)?.name || `#${agencyId}`,
        [contactRoleAgencies],
    );
    const { saveContactRoles, saving: savingContactRoles } = useContactRoleSaver({
        enabled: showContactRoles,
        adminId: id,
        pairs: contactPairs,
        centres: contactRoleCentres,
        changedByAdmin: contactRoleChangedByAdmin,
        nameOf: contactRoleCentreName,
        onPlanErrors: onContactRolePlanErrors,
        onSaveFailed: onContactRoleSaveFailed,
    });

    const persist = useCallback(
        async (data, byCentre: TopicsByCentre, onError?: () => void) => {
            const payload = { ...data };
            delete payload.topicsByAgency;
            delete payload[CONTACT_ROLES_FIELD];
            if (!isConsultantForm) {
                // Absent keeps the stored contact e-mail, "" clears it.
                payload[CONTACT_EMAIL_FIELD] = contactEmailForSave(
                    data[CONTACT_EMAIL_FIELD],
                    (singleData as { contactEmail?: string | null } | undefined)?.contactEmail,
                    isEditing,
                );
                // From the store, not `data`: a row that unmounted after a failed reload still counts.
                if (!(await saveContactRoles(form.getFieldValue(CONTACT_ROLES_FIELD)))) {
                    onError?.();
                    return;
                }
            }
            const centreIds = (data.agencies ?? []).map(({ value }) => String(value));
            // null = keep what is stored. Used when the pickers never loaded, and when a topic the
            // centre dropped is still held and nothing changed: the server would reject it (400).
            // Also when no centre shows a picker at all (#1026): stored topics stay untouched.
            const keepStored =
                isConsultantForm &&
                isEditing &&
                (!initialCentresRef.current ||
                    (!topicsChanged(initialCentresRef.current, centreIds, byCentre) &&
                        (centreIds.length === 0 || centresWithDroppedTopics(centreIds, byCentre).length > 0)));
            if (keepStored) {
                payload.topicIds = null;
            } else if (isConsultantForm) {
                const { topicIds, topicsByAgency } = buildTopicsPayload(centreIds, byCentre);
                payload.topicIds = topicIds;
                if (serverStoresTopicsPerCentre) {
                    payload.topicsByAgency = topicsByAgency;
                }
            }
            // Write the standing supervisor ONLY when the admin deliberately changed it. Anything
            // else — the field read-only because the record was unreadable, or the form mounted
            // from a stale detail cache — would mean submitting a value we did not actually know,
            // and since '' means "clear it" to the backend, an unrelated edit could silently drop
            // a supervisor nobody touched. Omitted, the backend leaves the assignment alone.
            if (!canWriteStandingSupervisor || !supervisorPickedByAdminRef.current) {
                delete payload.assignedSupervisorId;
                mutate(payload, { onError });
                return;
            }
            // `MuiSelectField` emits `undefined` when the admin clears it, but the backend reads
            // undefined as "leave the assignment untouched" — only '' clears it. Without this
            // coercion a standing supervisor could be set but never removed.
            mutate({ ...payload, assignedSupervisorId: payload.assignedSupervisorId ?? '' }, { onError });
        },
        [
            isConsultantForm,
            isEditing,
            centresWithDroppedTopics,
            serverStoresTopicsPerCentre,
            mutate,
            canWriteStandingSupervisor,
            saveContactRoles,
            singleData,
            form,
        ],
    );

    /** Admin#1216: what the admin picked, put into the dialog that asks before the counsellor moves. */
    const reviewTenantMove = useCallback(
        (data) => {
            const byCentre: TopicsByCentre = form.getFieldValue('topicsByAgency') ?? {};
            const centreIds = (data.agencies ?? []).map(({ value }) => String(value));
            // The move only takes a flat topic list, whatever the server stores for an ordinary save.
            if (showTopicPickers && refuseFlatListMismatch(centreIds, byCentre, true)) {
                return;
            }
            const nameOf = (tenantId: string | number) =>
                tenantsData.find((tenant) => String(tenant.id) === String(tenantId))?.name ?? `#${tenantId}`;
            setTenantMove({
                step: 'confirm',
                tenantId: String(data.tenantId),
                centreIds,
                // Without a picker the admin chose no topics, and the move starts without any.
                topicIds: showTopicPickers ? buildTopicsPayload(centreIds, byCentre).topicIds : undefined,
                consultantName: [data.firstname, data.lastname].filter(Boolean).join(' '),
                fromTraeger: nameOf(editedTenantId),
                toTraeger: nameOf(data.tenantId),
                centres: centreIds.map((centreId) => {
                    const centre = findCentre(filteredAgencies, centreId);
                    return centre ? centreLabel(centre) : centreId;
                }),
            });
        },
        [form, tenantsData, showTopicPickers, editedTenantId, filteredAgencies, refuseFlatListMismatch],
    );

    const confirmTenantMove = async () => {
        if (!tenantMove || tenantMove.step === 'saving') {
            return;
        }
        const { tenantId, centreIds, topicIds } = tenantMove;
        setTenantMove({ ...tenantMove, step: 'saving', error: undefined });
        try {
            const result = await changeConsultantTenant(id, { tenantId, centreIds, topicIds });
            setTenantMove((current) => current && { ...current, step: 'done', result });
        } catch (error) {
            const code = error instanceof ChangeConsultantTenantError ? error.code : CHANGE_TENANT_ERRORS.UNKNOWN;
            // The form stays as it was: nothing is lost, the admin can correct and try again.
            setTenantMove((current) => current && { ...current, step: 'confirm', error: code });
        }
    };

    const finishTenantMove = () => {
        // The lists and the detail record still show the old Träger until they are read again.
        [
            ['HAS_CONSULTANTS'],
            [AGENCY_CONSULTANTS_KEY],
            [typeOfUsers.toUpperCase()],
            ['CONSULTANT'],
            ['AGENCIES'],
        ].forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
        setTenantMove(null);
        navigate(`/admin/users/${typeOfUsers}`);
    };

    const onSave = useCallback(
        (data) => {
            if (traegerChosen) {
                reviewTenantMove(data);
                return;
            }
            const byCentre: TopicsByCentre = form.getFieldValue('topicsByAgency') ?? {};
            const centreIds = (data.agencies ?? []).map(({ value }) => String(value));
            // A topic change is saved as a whole, and the server refuses a topic the centre no
            // longer offers. So the admin removes the marked ones first, rather than losing them unseen.
            const blocking =
                isConsultantForm &&
                initialCentresRef.current &&
                topicsChanged(initialCentresRef.current, centreIds, byCentre)
                    ? centresWithDroppedTopics(centreIds, byCentre)
                    : [];
            if (blocking.length > 0) {
                form.setFields(
                    blocking.map((centreId) => ({
                        name: ['topicsByAgency', centreId],
                        errors: [t('counselor.topicsAtAgency.notOfferedBlocksChange')],
                    })),
                );
                form.scrollToField(['topicsByAgency', blocking[0]], { focus: true });
                return;
            }
            if (refuseFlatListMismatch(centreIds, byCentre)) {
                return;
            }
            const lost =
                isConsultantForm && initialCentresRef.current
                    ? findTopicsLostByMove({
                          initialCentreIds: initialCentresRef.current.ids,
                          centreIds,
                          initialByCentre: initialCentresRef.current.byCentre,
                          byCentre,
                          centres: filteredAgencies,
                      })
                    : null;
            if (lost) {
                setPendingMove({ data, lost });
                return;
            }
            persist(data, byCentre);
        },
        [
            traegerChosen,
            reviewTenantMove,
            isConsultantForm,
            filteredAgencies,
            form,
            persist,
            centresWithDroppedTopics,
            refuseFlatListMismatch,
            t,
        ],
    );

    const dropLostTopics = () => {
        persist(pendingMove.data, form.getFieldValue('topicsByAgency') ?? {});
        setPendingMove(null);
    };

    const addLostTopicsToTarget = async () => {
        const { data, lost } = pendingMove;
        const targetId = String(lost.target.id);
        const byCentre: TopicsByCentre = form.getFieldValue('topicsByAgency') ?? {};
        const targetTopics = [...(byCentre[targetId] ?? []), ...lost.topics];
        // Before the PUT: a refused save must not leave the centre changed.
        if (
            refuseFlatListMismatch(
                (data.agencies ?? []).map(({ value }) => String(value)),
                { ...byCentre, [targetId]: targetTopics },
            )
        ) {
            setPendingMove(null);
            return;
        }
        setAddingTopics(true);
        try {
            await addTopicsToAgency(
                targetId,
                lost.topics.map(({ value }) => value),
            );
        } catch (error) {
            const agency = centreLabel(lost.target);
            const reasons = {
                [ADD_TOPICS_ERRORS.FORBIDDEN]: t('counselor.topicsLostByMove.addForbidden', { agency }),
                [ADD_TOPICS_ERRORS.ONE_TOPIC_PER_AGENCY]: t('counselor.topicsLostByMove.oneTopicPerAgency', { agency }),
                [ADD_TOPICS_ERRORS.SETTINGS_UNAVAILABLE]: t('counselor.topicsLostByMove.settingsUnavailable'),
            };
            message.error({
                content: reasons[(error as Error)?.message] ?? t('counselor.topicsLostByMove.addFailed'),
            });
            return;
        } finally {
            setAddingTopics(false);
            // Also after a failure: a timed-out PUT may still have changed the centre.
            queryClient.invalidateQueries({ queryKey: ['AGENCIES'] });
            queryClient.invalidateQueries({ queryKey: ['AGENCY', targetId] });
        }
        form.setFieldValue(['topicsByAgency', targetId], targetTopics);
        // The centre keeps the topic: undoing the PUT could undo another admin's change. The form
        // keeps the move, so Save retries it.
        persist(data, { ...byCentre, [targetId]: targetTopics }, () =>
            message.warning({
                content: t('counselor.topicsLostByMove.addedButNotSaved', { agency: centreLabel(lost.target) }),
            }),
        );
        setPendingMove(null);
    };

    /**
     * The centres, and the topics picked at them, belong to one Träger. Choosing another one drops
     * them, and so does the memory of what the old centres held: a move takes no topic along
     * (UserService#1421). Choosing the counsellor's own Träger again brings the loaded state back.
     */
    const resetCentresForTraeger = (tenantId: string) => {
        heldByPickerRef.current = {};
        // `setFieldValue`, not `setFieldsValue`: that one merges into the old object instead of replacing it.
        if (String(tenantId) === String(editedTenantId)) {
            form.setFieldValue('agencies', convertToOptions(singleData?.agencies || [], AGENCY_LABEL_FIELDS, 'id'));
            form.setFieldValue('topicsByAgency', initialCentresRef.current?.byCentre ?? {});
            return;
        }
        form.setFieldValue('agencies', []);
        form.setFieldValue('topicsByAgency', {});
    };

    const onFinishFailed = useCallback(
        ({ errorFields }: ValidateErrorEntity) => {
            // Keep values; name what is missing and jump to it (#717 / #594.6 / #1475).
            reportFailedSubmit(errorFields, t, { formName: FORM_NAME });
        },
        [t],
    );
    const onCancel = useCallback(() => navigate(`/admin/users/${typeOfUsers}`), []);
    // This screen and the quick-create dialog render ONE field set. What this surface does not
    // offer is stated here rather than left out.
    const personalFieldExclusions = useMemo<ConsultantFieldName[]>(() => {
        const excluded = new Set<ConsultantFieldName>();

        if (!isConsultantForm) {
            CONSULTANT_ONLY_PROFILE_FIELDS.forEach((field) => excluded.add(field));
        }
        // Mirrors the backend gate (AuthenticatedUser#hasTenantLevelAdminRole).
        if (!canManageAdminRemarks) {
            excluded.add('adminRemarks');
        }
        // Credentials are set once, at creation, and only for account types that
        // have a login. Afterwards they are changed through the reset flow. A new
        // counsellor chooses their own password through the setup e-mail (#1144).
        if (isEditing || typeOfUsers !== TypeOfUser.AgencyAdmins) {
            excluded.add('password');
        }

        return [...excluded];
    }, [isConsultantForm, canManageAdminRemarks, isEditing, typeOfUsers]);
    // Once the detail record has loaded it is the only source, even when it cleared the name; the
    // search-list row is a fallback until then and may be stale.
    const storedPublicSlug = consultantById
        ? {
              publicSlug: consultantById.publicSlug || '',
              pendingPublicSlug: consultantById.pendingPublicSlug || '',
              publicSlugStatus: consultantById.publicSlugStatus || '',
          }
        : {
              publicSlug: singleData?.publicSlug || '',
              pendingPublicSlug: singleData?.pendingPublicSlug || '',
              publicSlugStatus: singleData?.publicSlugStatus || '',
          };
    const activePublicSlug = publicSlug || consultantById?.publicSlug;
    const pendingSlug = pendingPublicSlug || consultantById?.pendingPublicSlug;
    const slugStatus = publicSlugStatus || consultantById?.publicSlugStatus;
    let publicSlugAlertDescription = t('counselor.publicSlug.status.empty');

    if (pendingSlug) {
        publicSlugAlertDescription = t('counselor.publicSlug.status.pending', { slug: pendingSlug });
    } else if (slugStatus === 'REJECTED') {
        publicSlugAlertDescription = t('counselor.publicSlug.status.rejected');
    } else if (activePublicSlug) {
        publicSlugAlertDescription = t('counselor.publicSlug.status.active', { slug: activePublicSlug });
    }

    // The saved, live name only: a name still being typed (or awaiting approval) does not open yet.
    const publicContactLinkUrl = buildPublicContactLinkUrl(storedPublicSlug.publicSlug, appURL);

    const approvePendingPublicSlug = () => {
        form.setFieldsValue({
            publicSlug: pendingSlug,
            rejectPendingPublicSlug: false,
        });
        form.submit();
    };

    const rejectPendingPublicSlug = () => {
        form.setFieldsValue({
            rejectPendingPublicSlug: true,
        });
        form.submit();
    };

    // Superadmins pick the tenant in the form; other admins carry it in their token.
    const agencyTenantId = resolveAgencyTenantId(selectedTenant, userTenantId);

    const onAgencyCreated = (agency) => {
        const current = form.getFieldValue('agencies') || [];
        form.setFieldValue('agencies', [
            ...current,
            {
                value: String(agency.id),
                label: [agency.postcode, agency.name, agency.city].filter(Boolean).join(' '),
            },
        ]);
    };

    return (
        <Page isLoading={isLoadingConsultants || isLoading || isLoadingTopics || isLoadingConsultantById} stickyHeader>
            <Page.BackWithActions
                path={`/admin/users/${typeOfUsers}`}
                parentKey="sidebar.users"
                titleKey="agency.add.general.headline"
            >
                {showGrantConsultantIdentity && (
                    <GrantConsultantIdentityModal
                        adminId={id}
                        tenantId={singleData?.tenantId}
                        onSuccess={() => {
                            queryClient.invalidateQueries({ queryKey: [typeOfUsers.toUpperCase()] });
                            navigate(`/admin/users/${typeOfUsers}`);
                        }}
                    />
                )}
                {isReadOnly && (
                    <Button type="primary" onClick={() => setReadOnly(false)} data-tour-target="user-edit">
                        {t('edit')}
                    </Button>
                )}
                {!isReadOnly && (
                    <>
                        <Button type="text" className="admin-m3-text-button" onClick={onCancel}>
                            {t('btn.cancel')}
                        </Button>
                        <Button
                            type="primary"
                            onClick={() => form.submit()}
                            disabled={submitted || savingContactRoles || storingNewPicture}
                            data-tour-target="user-save"
                        >
                            {t('save')}
                        </Button>
                    </>
                )}
            </Page.BackWithActions>

            <OrisoMuiThemeProvider>
                <Form
                    className={profileStyles.form}
                    disabled={isReadOnly || storingNewPicture}
                    labelAlign="left"
                    labelWrap
                    layout="vertical"
                    form={form}
                    name={FORM_NAME}
                    onFinish={onSave}
                    // Fires for user-driven changes only, never for `setFieldsValue` — the one
                    // signal that separates an admin's pick from a background sync.
                    onValuesChange={(changedValues) => {
                        if ('assignedSupervisorId' in changedValues) {
                            supervisorPickedByAdminRef.current = true;
                        }
                        Object.keys(changedValues[CONTACT_ROLES_FIELD] ?? {}).forEach((agencyId) =>
                            contactRolesEditedRef.current.add(agencyId),
                        );
                        if (canChangeTraeger && 'tenantId' in changedValues) {
                            resetCentresForTraeger(changedValues.tenantId);
                        }
                        // The "remove the marked topics first" error has no rule to clear it.
                        Object.keys(changedValues.topicsByAgency ?? {}).forEach((centreId) =>
                            form.setFields([{ name: ['topicsByAgency', centreId], errors: [] }]),
                        );
                    }}
                    onFinishFailed={onFinishFailed}
                    initialValues={{
                        ...(singleData || {
                            formalLanguage: true,
                        }),
                        username: decodeUsername(singleData?.username || ''),
                        agencies: convertToOptions(singleData?.agencies || [], ['postcode', 'name', 'city'], 'id'),
                        assignedSupervisorId: storedSupervisorId || undefined,
                        // The search row carries the server's list; the form holds a map by centre id,
                        // filled once the centres are known. Never let the list in (#1302).
                        topicsByAgency: {},
                        ...storedPublicSlug,
                        rejectPendingPublicSlug: false,
                        tenantId:
                            singleData?.tenantId?.toString() || (userTenantId > 0 && userTenantId.toString()) || '',
                    }}
                >
                    <Row gutter={[20, 10]} data-tour-target="user-form">
                        <Col xs={24} lg={12}>
                            <Card titleKey="agency.edit.general.general_information">
                                <ConsultantPersonalFields
                                    exclude={personalFieldExclusions}
                                    disabled={isReadOnly}
                                    // The username IS the Keycloak identity; it cannot move once issued.
                                    usernameLocked={isEditing}
                                    setupEmailHint={!isEditing && typeOfUsers === TypeOfUser.Consultants}
                                />
                                {!isConsultantForm && <AdminContactEmailField disabled={isReadOnly} />}
                            </Card>
                        </Col>
                        <Col xs={24} lg={12}>
                            <Space direction="vertical" size={20} className={styles.columnStack}>
                                <Card titleKey="settings.title">
                                    <MuiSelectField
                                        name="tenantId"
                                        placeholder="tenantAdmins.form.tenant"
                                        required
                                        // Only a platform admin moves a counsellor to another Träger (#1216);
                                        // an existing admin's Träger stays fixed.
                                        disabled={isReadOnly || !isSuperAdmin || (isEditing && !canChangeTraeger)}
                                        help={traegerChosen ? 'counselor.changeTenant.saveHint' : undefined}
                                        className={styles.select}
                                        label="tenantAdmins.form.tenantAssignment"
                                        options={convertToOptions(tenantsData || [], 'name', 'id')}
                                    />

                                    <MuiSelectField
                                        name="agencies"
                                        label="agency"
                                        labelInValue
                                        isMulti
                                        placeholder="plsSelect"
                                        options={convertToOptions(filteredAgencies, AGENCY_LABEL_FIELDS, 'id')}
                                        rules={
                                            traegerChosen
                                                ? [
                                                      {
                                                          validator: (_rule, value) =>
                                                              (value?.length ?? 0) > 0
                                                                  ? Promise.resolve()
                                                                  : Promise.reject(
                                                                        new Error(
                                                                            t('counselor.changeTenant.centreRequired'),
                                                                        ),
                                                                    ),
                                                      },
                                                  ]
                                                : []
                                        }
                                    />

                                    <div className={styles.createAgency}>
                                        <CreateAgencyModal
                                            tenantId={agencyTenantId}
                                            disabled={isReadOnly}
                                            onSuccess={onAgencyCreated}
                                        />
                                    </div>

                                    {showTopicPickers && (
                                        <CentreTopicPickers
                                            selectedCentres={selectedAgencies}
                                            centres={filteredAgencies}
                                            topicName={topicName}
                                        />
                                    )}

                                    {isConsultantForm && (
                                        <ConsultantSettingsFields exclude={PAGE_SETTINGS_EXCLUSIONS}>
                                            {showStandingSupervisor && (
                                                <MuiSelectField
                                                    name="assignedSupervisorId"
                                                    label="counselor.assignedSupervisor"
                                                    placeholder="counselor.assignedSupervisor.placeholder"
                                                    help={standingSupervisorHelpKey}
                                                    options={supervisorOptions}
                                                    loading={isLoadingSupervisorCandidates}
                                                    // Disabled, not hidden: the admin should see
                                                    // that the assignment exists but cannot be
                                                    // edited right now, rather than the field
                                                    // vanishing.
                                                    disabled={!canWriteStandingSupervisor || supervisorCandidatesFailed}
                                                    allowClear
                                                    confirmEnable={confirmSupervision.confirmEnable}
                                                />
                                            )}
                                        </ConsultantSettingsFields>
                                    )}
                                    {/* OBP 2.1 #107: the first standing supervisor asks about the privacy policy. */}
                                    {confirmSupervision.dialog}
                                </Card>

                                {showContactRoles && (
                                    <ContactPersonForSection
                                        centres={contactRoleCentres}
                                        // The save plans from the values at Save; a later change would be lost.
                                        disabled={isReadOnly || savingContactRoles}
                                        loading={contactPairsLoading}
                                        failedCentres={contactRoleFailedCentres}
                                        onRetry={retryContactPairs}
                                    />
                                )}

                                {isConsultantForm && (
                                    <Card titleKey="counselor.picture.title">
                                        <ConsultantPictureControl
                                            consultantId={isEditing ? id : undefined}
                                            disabled={
                                                isReadOnly ||
                                                storingNewPicture ||
                                                !can(PermissionAction.Update, Resource.Consultant)
                                            }
                                            pendingDeletion={
                                                isEditing &&
                                                (consultantById?.status === 'IN_DELETION' ||
                                                    !isActiveDeleteDate(consultantById?.deleteDate))
                                            }
                                            onSelectedFileChange={isEditing ? undefined : setSelectedPicture}
                                        />
                                    </Card>
                                )}
                                {isConsultantForm && (
                                    <Card titleKey="counselor.publicSlug.status.title">
                                        <MuiFormField
                                            name="publicSlug"
                                            label={t('counselor.publicSlug')}
                                            placeholder={t('placeholder.publicSlug')}
                                            helpText={t('counselor.publicSlug.hint', { max: PUBLIC_SLUG_MAX_LENGTH })}
                                            rules={[
                                                {
                                                    // Same rule as the UserService, including the
                                                    // id-shaped names it rejects (ORISO-UserService#1534).
                                                    validator: (_, value?: string) => {
                                                        if (!value || isValidPublicSlug(value)) {
                                                            return Promise.resolve();
                                                        }
                                                        // Pasting bypasses maxLength; say why it is refused.
                                                        const reason =
                                                            value.length > PUBLIC_SLUG_MAX_LENGTH
                                                                ? t('message.error.publicSlug.maxLength', {
                                                                      max: PUBLIC_SLUG_MAX_LENGTH,
                                                                  })
                                                                : t('message.error.publicSlug.format');
                                                        return Promise.reject(new Error(reason));
                                                    },
                                                },
                                            ]}
                                            inputProps={{ maxLength: PUBLIC_SLUG_MAX_LENGTH }}
                                        />
                                        {isEditing && publicContactLinkUrl && (
                                            <CopyLinkRow
                                                value={publicContactLinkUrl}
                                                labelKey="counselor.publicSlug.url"
                                                copyKey="counselor.publicSlug.copy"
                                                copiedKey="counselor.publicSlug.copied"
                                            />
                                        )}
                                        <Form.Item name="pendingPublicSlug" hidden>
                                            <input />
                                        </Form.Item>
                                        <Form.Item name="publicSlugStatus" hidden>
                                            <input />
                                        </Form.Item>
                                        <Form.Item name="rejectPendingPublicSlug" hidden>
                                            <input />
                                        </Form.Item>
                                        {isEditing && (
                                            <HintText title={t('counselor.publicSlug.status.title')}>
                                                {publicSlugAlertDescription}
                                            </HintText>
                                        )}
                                        {pendingSlug && (
                                            <Space>
                                                <Button
                                                    type="primary"
                                                    disabled={isReadOnly}
                                                    onClick={approvePendingPublicSlug}
                                                >
                                                    {t('counselor.publicSlug.approve')}
                                                </Button>
                                                <Button disabled={isReadOnly} onClick={rejectPendingPublicSlug}>
                                                    {t('counselor.publicSlug.reject')}
                                                </Button>
                                            </Space>
                                        )}
                                    </Card>
                                )}
                            </Space>
                        </Col>
                    </Row>
                </Form>
                {isEditing && singleData && [TypeOfUser.Consultants, TypeOfUser.AgencyAdmins].includes(typeOfUsers) && (
                    <ManagedEntityStatus
                        entityKind="account"
                        entityName={`${singleData.firstname ?? ''} ${singleData.lastname ?? ''}`.trim()}
                        entityId={id}
                        targetTenantId={singleData.tenantId}
                        canManage={can(
                            PermissionAction.Update,
                            isConsultantForm ? Resource.Consultant : Resource.AgencyAdminUser,
                        )}
                    />
                )}
            </OrisoMuiThemeProvider>
            {tenantMove && (
                <ChangeTraegerDialog
                    consultantName={tenantMove.consultantName}
                    fromTraeger={tenantMove.fromTraeger}
                    toTraeger={tenantMove.toTraeger}
                    centres={tenantMove.centres}
                    // The server counts the open cases only while it moves the counsellor.
                    handoverLogHref={routePathNames.caseHandoverLogs}
                    step={tenantMove.step}
                    error={tenantMove.error}
                    result={tenantMove.result}
                    onConfirm={confirmTenantMove}
                    onCancel={() => setTenantMove(null)}
                    onDone={finishTenantMove}
                />
            )}
            {pendingMove && (
                <TopicsLostByMoveDialog
                    lost={pendingMove.lost}
                    // Role-level only: the permission model has no per-centre check. A centre the
                    // admin may not change answers 403, which addLostTopicsToTarget explains.
                    canEditTarget={can(PermissionAction.Update, Resource.Agency)}
                    oneTopicPerAgency={appSettings?.oneTopicPerAgencyEnabled === true}
                    busy={addingTopics}
                    onAddToTarget={addLostTopicsToTarget}
                    onDrop={dropLostTopics}
                    onCreateCentre={() => navigate(routePathNames.agencyAdd)}
                    onClose={() => !addingTopics && setPendingMove(null)}
                />
            )}
        </Page>
    );
};

export const UserEditOrAdd = () => {
    const { typeOfUsers, id } = useParams<{ id: string; typeOfUsers: TypeOfUser }>();
    const { can } = useUserPermissions();

    if (!id || (typeOfUsers !== TypeOfUser.Consultants && typeOfUsers !== TypeOfUser.AgencyAdmins)) {
        return <AccessDenied />;
    }

    if (typeOfUsers === TypeOfUser.AgencyAdmins) {
        const canOpenEditor =
            id === 'add'
                ? can(PermissionAction.Create, Resource.AgencyAdminUser)
                : can(PermissionAction.Read, Resource.AgencyAdminUser) &&
                  can(PermissionAction.Update, Resource.AgencyAdminUser);
        if (!canOpenEditor) {
            return <AccessDenied />;
        }
    }

    return <UserEditForm id={id} typeOfUsers={typeOfUsers} can={can} />;
};
