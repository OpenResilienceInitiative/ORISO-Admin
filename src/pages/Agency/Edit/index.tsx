import { Button, Form } from 'antd';
import { ReactElement, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import BusinessCenterOutlinedIcon from '@mui/icons-material/BusinessCenterOutlined';
import PrivacyTipOutlinedIcon from '@mui/icons-material/PrivacyTipOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import { GdprIcon, ImprintIcon } from '../../../components/CustomIcons/LegalIcons';
import { snackbar } from '../../../components/Snackbar';
import { OrisoMuiThemeProvider } from '../../../theme/OrisoMuiThemeProvider';
import { AgencyAccessError } from '../../../api/agency/getAgencyById';
import { PostCodeRange } from '../../../api/agency/getAgencyPostCodeRange';
import { normalizeTopicIds } from '../../../api/agency/normalizeTopicIds';
import routePathNames from '../../../appConfig';
import { Page } from '../../../components/Page';
import { CardGrid } from '../../../components/CardGrid';
import { DashboardEmptyState } from '../../../components/DashboardEmptyState/DashboardEmptyState';
import { useFeatureContext } from '../../../context/FeatureContext';
import { FeatureFlag } from '../../../enums/FeatureFlag';
import { Gender } from '../../../enums/Gender';
import { useAgencyData } from '../../../hooks/useAgencyData';
import { useAgencyPostCodesData } from '../../../hooks/useAgencyPostCodesData';
import { useAgencyUpdate } from '../../../hooks/useAgencyUpdate';
import { useTenantTopics } from '../../../hooks/useTenantTopics';
import { convertToOptions } from '../../../utils/convertToOptions';
import { AgencySettings } from './components/AgencySettings';
import { AgencyDepartmentDetails } from './components/DepartmentDetails';
import { AgencyGeneralInformation } from './components/GeneralInformation';
import { RegistrationSettings } from './components/RegistrationSettings';
import { ManagedEntityStatus } from '../../../components/EntityStatusCard';
import { AgencyMasterDataTile } from './components/MasterDataTile';
import { AgencyMatchingCriteria } from './components/MatchingCriteria';
import { AgencyTileGrid, type AgencyTile, type AgencyTileLayout } from './AgencyTileGrid';
import {
    contractDocumentsTileStatus,
    dataProtectionContactTileStatus,
    imprintTileStatus,
    privacyTileStatus,
    responsibleTileStatus,
    type LegalTileStatus,
} from './agencyLegalTileStatus';
import { CounsellingRelation } from '../../../enums/CounsellingRelation';
import { ReleaseToggle } from '../../../enums/ReleaseToggle';
import { useReleasesToggle } from '../../../hooks/useReleasesToggle.hook';
import { useAgencyLegalDataMissing } from '../../../hooks/useAgencyLegalDataMissing';
import { useTraegerDataProtectionOfficer } from '../../../hooks/useTraegerDataProtectionOfficer';
import { ResponsibleSettings } from './components/ResponsibleSettings';
import { ContactSettings } from './components/ContactSettings';
import { DataProcessingAgreementContainer } from '../../../components/Tenants/LegalSettings/components/DataProcessingAgreementContainer';
import { AgencyLegalTextWithTemplates } from '../../../components/Tenants/LegalSettings/components/AgencyLegalTextContainer/AgencyLegalTextWithTemplates';
import { LegalTemplateUnreadMarker } from '../../../components/Tenants/LegalSettings/components/LegalTemplateCompare/LegalTemplateUnreadMarker';
import { useHasUnreadLegalProposals } from '../../../components/Tenants/LegalSettings/hooks/useLegalProposalInbox';
import pageStyles from '../../../components/Page/styles.module.scss';
import { AgencyPermissionsSettings } from '../../../components/Tenants/AppSettings/PermissionsSettings/AgencyPermissionsSettings';
import { useUserRoles } from '../../../hooks/useUserRoles.hook';
import { useUserPermissions } from '../../../hooks/useUserPermission';
import { useSingleTenantData } from '../../../hooks/useSingleTenantData';
import { AgencyErstantwortSettings } from '../../../components/Tenants/AppSettings/ErstantwortSettings/AgencyErstantwort';
import type { ErstantwortContentMap } from '../../../components/Tenants/AppSettings/ErstantwortSettings/ErstantwortTextsCard';
import { PermissionAction } from '../../../enums/PermissionAction';
import { Resource } from '../../../enums/Resource';
import { AgencyContactPersonTile } from './components/ContactPersonSettings/AgencyContactPersonTile';
import {
    ContactPersonCreateCard,
    contactPersonFromCreateForm,
} from './components/ContactPersonSettings/ContactPersonCreateCard';
import { resolveAgencyTenantId } from '../../../api/agency/addAgencyData';
import { putAgencyContactPerson } from '../../../api/contactPerson/contactPersonApi';
import { parseUserAuthInfo } from '../../../utils/parseUserAuthInfo';
import { LiveChatLinks } from '../../../components/LiveChatLinks';
import { resolveAgencyLiveChatLinksAccess } from '../../../constants/liveChatLinksAccess';
import { useDpaGate } from '../../../hooks/useDpaGate.hook';
import { canStartNewCounselling } from '../../../utils/dpaBlockerGate';
import { isFieldMounted, parseAgencyFieldValidationError } from '../../../api/agency/agencyValidationError';
import { AccessDenied } from '../../ErrorPages/AccessDenied';
import { describeAgencyValidationErrors, ValidationErrorField } from './agencyValidationFeedback';
import { HintText } from '../../../components/HintText';
import { CentreLegalTextsDialog } from '../../../components/CentreLegalTextsDialog';
import { CentreLegalBlockNotice } from '../../../components/CentreLegalBlockNotice';

function hasOnlyDefaultRangeDefined(data: PostCodeRange[]) {
    return data?.length === 0 || (data?.length === 1 && data[0].from === '00000' && data[0].until === '99999');
}

/** ORISO-Frontend#2926: the service's reason when an active centre would be left without a topic. */
const AGENCY_CONTAINS_NO_TOPICS = 'AGENCY_CONTAINS_NO_TOPICS';
/** ORISO-Frontend#3068: the service's reason when a centre without own published legal texts goes active. */
const AGENCY_LEGAL_TEXTS_MISSING = 'AGENCY_LEGAL_TEXTS_MISSING';
const NO_TOPIC_KEY = 'entityStatus.activationNoTopic';
/** No active topic exists, so none can be assigned here: only the platform admin manages the topic catalogue. */
const NO_ACTIVE_TOPIC_KEY = 'entityStatus.activationNoActiveTopic';

const DEFAULT_MIN_AGE = 18;
const DEFAULT_MAX_AGE = 100;

type AgencySettingsSection = 'general' | 'legal' | 'functionalities' | 'erstantwort';

interface AgencyPageEditProps {
    section?: AgencySettingsSection;
    /**
     * How the Rechtliches tab lays out its tiles. `raster` gives the document tiles the whole row;
     * `collapsible` folds every tile up to its header, the first one open.
     */
    legalLayout?: AgencyTileLayout;
}

const getEntityId = (value: unknown) => {
    if (typeof value === 'number' || typeof value === 'string') {
        return String(value);
    }

    if (value && typeof value === 'object' && 'id' in value) {
        const { id } = value as { id?: unknown };
        return typeof id === 'number' || typeof id === 'string' ? String(id) : '';
    }

    return '';
};

const AgencyPageEditForm = ({
    id,
    section,
    legalLayout,
    canCreateAgency,
}: {
    id?: string;
    section: AgencySettingsSection;
    legalLayout: AgencyTileLayout;
    canCreateAgency: boolean;
}) => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const isEditing = id !== 'add';
    const isLegalSection = section === 'legal';
    const isFunctionalitiesSection = section === 'functionalities';
    const isErstantwortSection = section === 'erstantwort';
    const { can: canDo } = useUserPermissions();
    const [isReadOnly, setReadOnly] = useState(isEditing);
    const [submitted, setSubmitted] = useState(false);
    const [legalTextsRefusal, setLegalTextsRefusal] = useState(false);
    const openLegalTexts = () => navigate(`${routePathNames.agency}/${id}/legal-settings`);
    const [departmentFieldRequest, setDepartmentFieldRequest] = useState(0);
    const { data: agencyData, isLoading, error: agencyError } = useAgencyData({ id });
    // 403 and 404 are surfaced identically here so a foreign agency's mere existence
    // isn't observable from the UI. Any other failure keeps rendering the (empty) page
    // as before, since fetchData's generic toast already told the user something broke.
    const isAgencyInaccessible = isEditing && !isLoading && agencyError instanceof AgencyAccessError;
    const { data: postCodes, isLoading: isLoadingPostCodes } = useAgencyPostCodesData({ id });
    const { isEnabled } = useFeatureContext();
    const { isEnabled: isReleaseToggleEnabled } = useReleasesToggle();
    const { isSuperAdmin, isTenantScopedAdmin, tenantId, hasRole } = useUserRoles();
    const showLiveChatLinks =
        resolveAgencyLiveChatLinksAccess({ isSuperAdmin, isTenantScopedAdmin, hasRole }) === 'read';
    const {
        data: dpaGate,
        isLoading: isDpaGateLoading,
        isError: isDpaGateError,
        refetch: refetchDpaGate,
    } = useDpaGate(tenantId ?? 0, !isEditing && isTenantScopedAdmin);
    const [form] = Form.useForm();
    const { mutate, mutateAsync, isPending: isAgencySaving } = useAgencyUpdate(id);
    const { data: tenantTopics } = useTenantTopics(true);
    const legalDataMissing = useAgencyLegalDataMissing(agencyData);
    const hasNewLegalTemplate = useHasUnreadLegalProposals('agency', id, isEditing && !isAgencyInaccessible);
    let legalTabIcon: ReactElement | null = null;
    if (legalDataMissing) legalTabIcon = <ErrorOutlinedIcon color="error" />;
    else if (hasNewLegalTemplate) legalTabIcon = <LegalTemplateUnreadMarker />;
    const agencyTenantId = getEntityId(agencyData?.tenantId);
    const { data: traegerDpo } = useTraegerDataProtectionOfficer(agencyTenantId);
    /* The centre writes the Träger's single German variant and translates into its languages. An
       agency admin may not read the Träger: then German formal and no translation targets apply. */
    const { data: traegerSettings } = useSingleTenantData({
        id: agencyTenantId ?? '',
        enabled: isErstantwortSection && agencyTenantId != null,
        retry: false,
    });
    const agencySettingsTabs = isAgencyInaccessible
        ? []
        : [
              {
                  titleKey: 'settings.subhead.masterData',
                  to: `${routePathNames.agency}/${id}/general`,
                  iconName: 'master_data',
                  icon: legalDataMissing ? <ErrorOutlinedIcon color="error" /> : null,
              },
              isEditing && {
                  titleKey: 'settings.subhead.legal',
                  to: `${routePathNames.agency}/${id}/legal-settings`,
                  iconName: 'legal',
                  icon: legalTabIcon,
              },
              // ADR-018 §6: the centre's own Erstantwort texts, above the Träger's.
              isEditing && {
                  titleKey: 'settings.subhead.agencyErstantwort',
                  to: `${routePathNames.agency}/${id}/erstantwort`,
                  iconName: 'erstantwort',
              },
              isEditing && {
                  titleKey: 'settings.subhead.functionAccess',
                  to: `${routePathNames.agency}/${id}/functionalities`,
                  iconName: 'functionality_access',
              },
          ];
    const isAgencyCreationDpaBlocked =
        !isEditing && isTenantScopedAdmin && (isDpaGateLoading || isDpaGateError || !canStartNewCounselling(dpaGate));

    const demographicsInitialValues = isEnabled(FeatureFlag.Demographics)
        ? {
              demographics: {
                  age:
                      agencyData?.demographics?.ageFrom !== undefined
                          ? [agencyData.demographics.ageFrom, agencyData.demographics.ageTo]
                          : [DEFAULT_MIN_AGE, DEFAULT_MAX_AGE],
                  genders: (agencyData?.demographics?.genders || Object.values(Gender)).map((gender) => ({
                      value: gender,
                      label: t(`agency.gender.option.${gender.toLowerCase()}`),
                  })),
              },
          }
        : {};

    const counsellingRelationsInitialValues = isReleaseToggleEnabled(ReleaseToggle.COUNSELLING_RELATIONS)
        ? {
              counsellingRelations: (agencyData?.counsellingRelations || Object.values(CounsellingRelation)).map(
                  (relation) => ({
                      value: relation,
                      label: t(`agency.relation.option.${relation.replace('_COUNSELLING', '').toLowerCase()}`),
                  }),
              ),
          }
        : {};

    const initialValues = {
        ...agencyData,
        postCodes: postCodes?.length > 0 ? postCodes : [{ from: '00000', until: '99999' }],
        ...demographicsInitialValues,
        ...counsellingRelationsInitialValues,
        postCodeRangesActive: !hasOnlyDefaultRangeDefined(postCodes || []),
        online: agencyData?.id ? !agencyData?.offline : false,
        teamAgency: Boolean(agencyData?.teamAgency),
        // ADR-014: load every department, not just the first. Taking [0] here was the entry point
        // of the data loss — the form then sent that single topic back and the backend deleted the
        // other agency_topic rows together with their published legal texts.
        topicIds: convertToOptions(agencyData?.topics, 'name', 'id', true),
        tenantId: agencyTenantId,
    };

    const buildAgencyUpdateData = useCallback(
        (formData) => {
            const mergedFormData = {
                ...initialValues,
                ...formData,
                dataProtection: {
                    ...initialValues.dataProtection,
                    ...formData.dataProtection,
                },
                content: {
                    ...initialValues.content,
                    ...formData.content,
                },
            };

            return {
                ...mergedFormData,
                demographics:
                    mergedFormData.demographics?.age !== undefined
                        ? {
                              ageFrom: mergedFormData.demographics.age[0],
                              ageTo: mergedFormData.demographics.age[1],
                              genders: mergedFormData.demographics.genders.map(({ value }) => value),
                          }
                        : mergedFormData.demographics,
                topicIds: normalizeTopicIds(mergedFormData.topicIds),
                offline: !mergedFormData.online,
                counsellingRelations: mergedFormData.counsellingRelations?.map(
                    (relation) => relation.value || relation,
                ),
                tenantId: parseInt(mergedFormData.tenantId, 10),
            };
        },
        [initialValues],
    );

    // Mutation callbacks are skipped after an unmount; the dependent contact write must not be (#1534).
    const isMounted = useRef(true);
    useEffect(() => {
        isMounted.current = true;
        return () => {
            isMounted.current = false;
        };
    }, []);

    /**
     * ORISO-Frontend#2926: a Beratungsstelle cannot be active without a topic. The message lands on the
     * topic field when the form shows one, otherwise it is said in a notification.
     */
    const showNoTopicError = useCallback(
        (cardForm?: ReturnType<typeof Form.useForm>[0]) => {
            const message = t(NO_TOPIC_KEY);
            if (cardForm && isFieldMounted(cardForm, 'topicIds')) {
                cardForm.setFields([{ name: 'topicIds', errors: [message] }]);
                cardForm.scrollToField('topicIds', { focus: true });
                return;
            }
            snackbar.error({ message });
        },
        [t],
    );

    const persistAgency = useCallback(
        (formData) => {
            if (!isEditing && !canCreateAgency) return;

            mutateAsync(buildAgencyUpdateData(formData)).then(
                (response) => {
                    // #1534: the contact person needs the id of the new centre, so it is saved
                    // after the centre exists, even if the user has left the page meanwhile.
                    // A failure keeps the centre and says so.
                    const contactPerson = isEditing ? null : contactPersonFromCreateForm(formData);
                    const newAgencyId = Number(response?.id);
                    if (contactPerson && Number.isFinite(newAgencyId) && newAgencyId > 0) {
                        const newTenantId =
                            Number(getEntityId(response?.tenantId)) ||
                            resolveAgencyTenantId(formData.tenantId, parseUserAuthInfo().tenantId);
                        putAgencyContactPerson(
                            newAgencyId,
                            contactPerson,
                            isSuperAdmin ? newTenantId : undefined,
                        ).catch(() => snackbar.warning({ message: t('message.agency.contactPersonFailed') }));
                    }

                    if (!isMounted.current) return;
                    navigate(routePathNames.agency);

                    snackbar.success({
                        message: t(`message.agency.${isEditing ? 'updated' : 'add'}`),
                        duration: 3,
                    });
                    if (response?.consultantAssignmentFailed) {
                        snackbar.warning({
                            message: t('message.agency.consultantAssignmentFailed'),
                        });
                    }
                    setSubmitted(false);
                    setReadOnly(true);
                },
                (error) => {
                    if (!isMounted.current) return;
                    setSubmitted(false);
                    if (
                        error instanceof Response &&
                        error.status === 400 &&
                        error.headers.get('X-Reason') === AGENCY_CONTAINS_NO_TOPICS
                    ) {
                        showNoTopicError(form);
                    }
                },
            );
        },
        [
            buildAgencyUpdateData,
            canCreateAgency,
            form,
            isEditing,
            isSuperAdmin,
            mutateAsync,
            navigate,
            showNoTopicError,
            t,
        ],
    );

    /**
     * antd stops at its own validation and never reaches `onSubmit`, so the
     * tenant notification above cannot fire for an empty required field. The
     * agency form is taller than the viewport and its required fields sit in
     * three different cards: submitting from the top looked like the Save
     * button did nothing at all. Say what is missing and scroll to it.
     */
    const onValidationFailed = useCallback(
        ({ errorFields }: { errorFields?: ValidationErrorField[] }) => {
            const fields = describeAgencyValidationErrors(errorFields, t);

            snackbar.error({
                message: t('agency.edit.form.validationFailed'),
                description: fields || t('form.errors.required'),
            });
        },
        [t],
    );

    const onSubmit = useCallback(
        (formData) => {
            setSubmitted(true);

            const selectedTenantId = Number(formData?.tenantId);
            if (isSuperAdmin && (!Number.isFinite(selectedTenantId) || selectedTenantId <= 0)) {
                form.setFields([
                    {
                        name: 'tenantId',
                        errors: [t('form.errors.required')],
                    },
                ]);
                snackbar.error({
                    message: t('agency.edit.general.more_settings.tenant.title'),
                    description: t('form.errors.required'),
                });
                setSubmitted(false);
                return;
            }

            // ORISO-Frontend#2926: a centre that is online needs at least one topic. Say so on the topic field.
            // Only where that field is shown (the Träger offers topics); otherwise the service creates the
            // centre offline anyway.
            const topicFieldShown = (tenantTopics?.length ?? 0) > 0;
            if (topicFieldShown && formData.online === true && normalizeTopicIds(formData.topicIds).length === 0) {
                showNoTopicError(form);
                setSubmitted(false);
                return;
            }

            persistAgency(formData);
        },
        [form, isSuperAdmin, persistAgency, showNoTopicError, t, tenantTopics?.length],
    );

    const persistCard = useCallback(
        (formData, options?: { onError?: () => void; form?: ReturnType<typeof Form.useForm>[0] }) => {
            // Card forms deliberately submit only their own nested fields. Passing a
            // full snapshot here lets a fast follow-up card save re-send stale nulls
            // before the invalidated agency query has completed, wiping the previous
            // card. useAgencyUpdate merges this narrow patch into its latest cache.
            mutate(formData, {
                onError: async (error) => {
                    options?.onError?.();
                    if (
                        error instanceof Response &&
                        error.status === 400 &&
                        error.headers.get('X-Reason') === AGENCY_CONTAINS_NO_TOPICS
                    ) {
                        showNoTopicError(options?.form);
                        return;
                    }
                    if (
                        error instanceof Response &&
                        error.status === 400 &&
                        error.headers.get('X-Reason') === AGENCY_LEGAL_TEXTS_MISSING
                    ) {
                        setLegalTextsRefusal(true);
                        return;
                    }
                    const validationError = await parseAgencyFieldValidationError(error);
                    if (validationError) {
                        const message = t(validationError.translationKey);
                        if (options?.form && isFieldMounted(options.form, validationError.fieldName)) {
                            options.form.setFields([{ name: validationError.fieldName, errors: [message] }]);
                            options.form.scrollToField(validationError.fieldName, { focus: true });
                            return;
                        }
                        // The field lives on another card (the visibility switch is rejected for
                        // an incomplete data protection contact): say what is missing instead.
                        snackbar.error({ message });
                        return;
                    }

                    if (error instanceof Response && error.status === 400) {
                        snackbar.error({
                            message: t('message.error.default'),
                        });
                    }
                },
                onSuccess: (response) => {
                    snackbar.success({
                        message: t(`message.agency.${isEditing ? 'updated' : 'add'}`),
                        duration: 3,
                    });
                    // A card save can assign counsellors too, so the same warning
                    // persistAgency shows belongs here. Without it the card reports
                    // success while the counsellor silently stayed unassigned.
                    if (response?.consultantAssignmentFailed) {
                        snackbar.warning({
                            message: t('message.agency.consultantAssignmentFailed'),
                        });
                    }
                },
            });
        },
        [isEditing, mutate, showNoTopicError, t],
    );

    // ORISO-Frontend#2926: without a saved topic the centre cannot be switched active; the status block
    // says so and keeps its save closed. The service refuses the same (AGENCY_CONTAINS_NO_TOPICS).
    // With no active topic on offer, none can be assigned here, so the message names who can fix it (topics are
    // the platform admin's, userRolesToPermissions). Only for an admin of the centre's own Träger (the topic
    // endpoint answers for the signed-in tenant), and only from a list that really loaded: the shared query
    // turns a failing topic service into [].
    const centreHasNoTopic = normalizeTopicIds(initialValues.topicIds).length === 0;
    const signedInToCentreTraeger =
        isTenantScopedAdmin && tenantId != null && agencyTenantId !== undefined && String(tenantId) === agencyTenantId;
    const { data: verifiedTraegerTopics, isSuccess: traegerTopicsLoaded } = useTenantTopics(
        true,
        isEditing && centreHasNoTopic && signedInToCentreTraeger,
        { failClosed: true },
    );
    const noActiveTopicOffered = traegerTopicsLoaded && verifiedTraegerTopics?.length === 0;
    let activationBlockedReason: string | undefined;
    if (centreHasNoTopic) {
        activationBlockedReason = noActiveTopicOffered ? NO_ACTIVE_TOPIC_KEY : NO_TOPIC_KEY;
    }

    const onCancel = useCallback(() => {
        if (isEditing) {
            form.resetFields();
            setReadOnly(true);
        } else {
            navigate(routePathNames.agency);
        }
    }, [form, isEditing, navigate]);

    const renderGeneralSettings = () => {
        if (isEditing) {
            // The order of the tiles on this tab. Moving a setting to another tile is a one-line change here.
            const masterDataTiles: AgencyTile[] = [
                {
                    id: 'master-data',
                    span: 3,
                    node: (
                        <AgencyMasterDataTile
                            initialValues={initialValues}
                            onSave={persistCard}
                            departmentFieldRequest={departmentFieldRequest}
                            status={
                                <ManagedEntityStatus
                                    embedded
                                    entityKind="agency"
                                    entityName={agencyData?.name}
                                    entityId={id}
                                    canManage
                                    targetTenantId={agencyTenantId}
                                    activationBlockedReason={activationBlockedReason}
                                    missingLegalTexts={agencyData?.missingLegalTexts}
                                    onOpenLegalTexts={openLegalTexts}
                                />
                            }
                        />
                    ),
                },
                {
                    id: 'department-details',
                    node: (
                        <AgencyDepartmentDetails
                            agencyData={agencyData}
                            // The Fachbereich field only renders when the tenant offers topics.
                            onAddDepartment={
                                tenantTopics?.length > 0
                                    ? () => setDepartmentFieldRequest((request) => request + 1)
                                    : undefined
                            }
                        />
                    ),
                },
                {
                    id: 'contact-person',
                    node: (
                        <AgencyContactPersonTile agencyId={Number(id)} tenantId={Number(agencyTenantId) || undefined} />
                    ),
                },
                // ADR-040 decision 11: the platform admin and the Träger admin set the centre's criteria.
                ...(id && (isSuperAdmin || isTenantScopedAdmin)
                    ? [{ id: 'matching', node: <AgencyMatchingCriteria agencyId={id} /> }]
                    : []),
            ];

            return (
                <OrisoMuiThemeProvider>
                    <AgencyTileGrid tiles={masterDataTiles} />
                </OrisoMuiThemeProvider>
            );
        }

        return (
            <OrisoMuiThemeProvider>
                <Form
                    initialValues={initialValues}
                    labelAlign="left"
                    labelWrap
                    layout="vertical"
                    form={form}
                    size="large"
                    disabled={isReadOnly}
                    onFinish={onSubmit}
                    onFinishFailed={onValidationFailed}
                    scrollToFirstError={{ behavior: 'smooth', block: 'center' }}
                >
                    <h3 className={pageStyles.backHeadline}>{t(`agency.edit.settings.general.title`)}</h3>
                    {/* #620: the create flow shares the row width responsively (CardGrid)
                        instead of the fixed-width horizontal CardDeck — cards split 50/50
                        while two fit and stack below the floor, so FieldGrid can reach
                        its multi-column layout inside each card. */}
                    <CardGrid minCardWidth={425} maxColumns={2}>
                        <AgencyGeneralInformation />
                        <RegistrationSettings />
                        <AgencySettings isEditMode={isEditing} />
                        <ContactPersonCreateCard />
                    </CardGrid>
                </Form>
            </OrisoMuiThemeProvider>
        );
    };

    const renderFunctionalitiesSettings = () => (
        <>
            {/* Agency-scoped toggles (the agency's own settings JSON) — not the tenant's. */}
            <AgencyPermissionsSettings
                agencyId={id}
                liveChatLinks={showLiveChatLinks ? <LiveChatLinks mode="read" /> : undefined}
            />
        </>
    );

    const renderLegacyFunctionalitiesSettings = () => (
        <Form
            initialValues={initialValues}
            labelAlign="left"
            labelWrap
            layout="vertical"
            form={form}
            size="large"
            disabled={isReadOnly}
            onFinish={onSubmit}
            onFinishFailed={onValidationFailed}
            scrollToFirstError={{ behavior: 'smooth', block: 'center' }}
        >
            <h3 className={pageStyles.backHeadline}>{t('agency.edit.settings.functionalities.title')}</h3>
            {/* #620: a single card in a fixed 392px deck rendered needlessly narrow —
                the grid lets it use the row up to the shared card floor. */}
            <CardGrid minCardWidth={425} maxColumns={2}>
                <AgencySettings isEditMode={isEditing} />
            </CardGrid>
        </Form>
    );

    const renderLegalSettings = () => {
        // The order of the tiles on this tab. Moving a setting to another tile is a one-line change here.
        const summary = (icon: ReactElement, titleKey: string, status: LegalTileStatus) => ({
            icon,
            title: t(titleKey),
            status: t(status.key),
            statusTone: status.tone,
        });
        const legalTiles: AgencyTile[] = [
            {
                id: 'responsible',
                summary: summary(
                    <BusinessCenterOutlinedIcon />,
                    'agency.edit.settings.legal.responsible.title',
                    responsibleTileStatus(agencyData),
                ),
                node: <ResponsibleSettings initialValues={initialValues} onSave={persistCard} />,
            },
            {
                id: 'data-protection-contact',
                summary: summary(
                    <PrivacyTipOutlinedIcon />,
                    'agency.edit.settings.legal.contact.title',
                    dataProtectionContactTileStatus(agencyData, traegerDpo),
                ),
                node: <ContactSettings initialValues={initialValues} onSave={persistCard} traegerDpo={traegerDpo} />,
            },
            {
                id: 'contract-documents',
                ownCollapsibleTile: legalLayout === 'collapsible',
                summary: summary(
                    <DescriptionOutlinedIcon />,
                    'tenants.legal.dataProcessingAgreement.title',
                    contractDocumentsTileStatus(),
                ),
                document: true,
                span: 3,
                // The DPA is managed at tenant (Träger) level — agency admins get a read-only view.
                node: (
                    <DataProcessingAgreementContainer
                        tenantId={agencyTenantId}
                        readOnly
                        collapsible={legalLayout === 'collapsible'}
                    />
                ),
            },
            {
                id: 'imprint',
                ownCollapsibleTile: legalLayout === 'collapsible',
                summary: summary(<ImprintIcon />, 'tenants.legal.agencyImprint.title', imprintTileStatus(agencyData)),
                document: true,
                span: 3,
                /* ADR-014: one editor per legal-text kind for the whole Beratungsstelle; the
                   Fachbereich is chosen in the editor's lower function bar (Figma 1261:52149),
                   with "Alle Fachbereiche" editing the inheritable agency-wide text. */
                node: (
                    <AgencyLegalTextWithTemplates
                        collapsible={legalLayout === 'collapsible'}
                        agencyData={agencyData}
                        field="imprint"
                        saving={isAgencySaving}
                    />
                ),
            },
            {
                id: 'privacy',
                ownCollapsibleTile: legalLayout === 'collapsible',
                summary: summary(
                    <GdprIcon />,
                    'tenants.legal.agencyDataProtection.title',
                    privacyTileStatus(agencyData),
                ),
                document: true,
                span: 3,
                node: (
                    <AgencyLegalTextWithTemplates
                        collapsible={legalLayout === 'collapsible'}
                        agencyData={agencyData}
                        field="privacy"
                        saving={isAgencySaving}
                    />
                ),
            },
        ];

        return <AgencyTileGrid tiles={legalTiles} layout={legalLayout} />;
    };

    const renderPageBody = () => (
        <>
            {isEditing && (
                <CentreLegalBlockNotice
                    centre={agencyData}
                    onOpenLegalTexts={isLegalSection ? undefined : openLegalTexts}
                />
            )}
            {isLegalSection && renderLegalSettings()}
            {isFunctionalitiesSection &&
                (isEditing ? renderFunctionalitiesSettings() : renderLegacyFunctionalitiesSettings())}
            {isErstantwortSection && isEditing && id && (
                <AgencyErstantwortSettings
                    agencyId={id}
                    languageFormal={traegerSettings?.settings?.extendedSettings?.languageFormal}
                    activeLanguages={traegerSettings?.settings?.activeLanguages}
                    traegerContent={traegerSettings?.content as ErstantwortContentMap | undefined}
                    readOnly={!canDo(PermissionAction.Update, Resource.Agency)}
                />
            )}
            {!isLegalSection && !isFunctionalitiesSection && !isErstantwortSection && renderGeneralSettings()}
        </>
    );

    let agencyContent;
    if (isAgencyInaccessible) {
        agencyContent = (
            <DashboardEmptyState
                icon={<ErrorOutlinedIcon fontSize="large" />}
                title={t('agency.edit.notFound.title')}
                description={t('agency.edit.notFound.description')}
                action={{
                    label: t('agency.edit.notFound.backToOverview'),
                    onClick: () => navigate(routePathNames.agency),
                }}
            />
        );
    } else if (isAgencyCreationDpaBlocked) {
        agencyContent = (
            <HintText
                title={t('agency.dpaGate.title')}
                actions={[
                    { label: t('tenants.legal.version.retry'), onClick: () => refetchDpaGate() },
                    {
                        label: t('agency.dpaGate.openLegalSettings'),
                        onClick: () => navigate(`${routePathNames.themeSettings}/legal`),
                    },
                ]}
            >
                {t('agency.dpaGate.description')}
            </HintText>
        );
    } else {
        agencyContent = renderPageBody();
    }

    return (
        <Page isLoading={isLoading || isLoadingPostCodes} stickyHeader>
            <Page.BackWithActions
                path={routePathNames.agency}
                parentKey="sidebar.agency"
                title={
                    isEditing
                        ? agencyData?.name || t<string>('agency.edit.general.headline')
                        : t<string>('agency.edit.general.headline')
                }
                tabs={agencySettingsTabs}
            >
                {!isAgencyInaccessible &&
                    !isAgencyCreationDpaBlocked &&
                    isReadOnly &&
                    !isEditing &&
                    !isLegalSection && (
                        <Button type="primary" onClick={() => setReadOnly(false)}>
                            {t('edit')}
                        </Button>
                    )}
                {!isAgencyInaccessible &&
                    !isAgencyCreationDpaBlocked &&
                    !isReadOnly &&
                    !isEditing &&
                    !isLegalSection && (
                        <>
                            <Button type="text" className="admin-m3-text-button" onClick={onCancel}>
                                {t('btn.cancel')}
                            </Button>
                            {/* T-W7: the page's main action, as in the other edit shells. */}
                            <Button type="primary" onClick={() => form.submit()} disabled={submitted}>
                                {t('save')}
                            </Button>
                        </>
                    )}
            </Page.BackWithActions>
            {agencyContent}
            <CentreLegalTextsDialog
                open={legalTextsRefusal}
                missingLegalTexts={agencyData?.missingLegalTexts}
                onOpenLegalTexts={() => {
                    setLegalTextsRefusal(false);
                    openLegalTexts();
                }}
                onClose={() => setLegalTextsRefusal(false)}
            />
        </Page>
    );
};

export const AgencyPageEdit = ({ section = 'general', legalLayout = 'collapsible' }: AgencyPageEditProps) => {
    const { id } = useParams();
    const { can } = useUserPermissions();
    const canCreateAgency = can(PermissionAction.Create, Resource.Agency);

    if (id === 'add' && !canCreateAgency) {
        return <AccessDenied />;
    }

    return <AgencyPageEditForm id={id} section={section} legalLayout={legalLayout} canCreateAgency={canCreateAgency} />;
};
