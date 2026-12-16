import { Skeleton } from 'antd';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminFeedback } from '../../../../../hooks/useAdminFeedback';
import { useDepartmentDpp } from '../../../../../hooks/useDepartmentDpp.hook';
import { useDepartmentImprint } from '../../../../../hooks/useDepartmentImprint.hook';
import { usePublishDepartmentDpp } from '../../../../../hooks/usePublishDepartmentDpp.hook';
import { usePublishDepartmentImprint } from '../../../../../hooks/usePublishDepartmentImprint.hook';
import { discardDepartmentLegalDraft } from '../../../../../api/agency/discardDepartmentLegalDraft';
import { useSingleTenantData } from '../../../../../hooks/useSingleTenantData';
import { useTenantAdminData } from '../../../../../hooks/useTenantAdminData.hook';
import { useLegalTextVersions } from '../../../../../hooks/useLegalTextVersions.hook';
import { useTranslateLegalContent } from '../../../../../hooks/useTranslateLegalContent.hook';
import { useUserPermissions } from '../../../../../hooks/useUserPermission';
import { useUserData } from '../../../../../hooks/useUserData.hook';
import { useLegalDraft } from '../../hooks/useLegalDraft';
import { useAgencyLegalDraft } from '../../hooks/useAgencyLegalDraft';
import { useLegalTextReadOnlyReason } from '../../hooks/useLegalTextReadOnlyReason';
import { isEmptyLegalContent } from '../../utils/legalHelpTexts';
import { PermissionAction } from '../../../../../enums/PermissionAction';
import { Resource } from '../../../../../enums/Resource';
import { AgencyData } from '../../../../../types/agency';
import { isLegalDocumentPayload } from '../../../../../types/dpp';
import { LegalTextKind } from '../../../../../types/legalVersion';
import type { AgencyLegalDraft } from '../../../../../api/agency/legalDrafts';
import type { LegalProposalAdoptionMode } from '../../../../../api/tenant/legalProposals';
import type { AgencyTemplateInbox } from '../../hooks/useLegalProposalInbox';
import { LegalTemplateCompare } from '../LegalTemplateCompare';
import { DepartmentDataProtectionCard, DepartmentPublicationStatus } from '../DepartmentDataProtectionCard';
import { ALL_DEPARTMENTS, DepartmentSelect } from '../DepartmentSelect';
import { TenantLegalDraftNotice } from '../TenantLegalDraftNotice';
import { TenantLegalDraftStatus, useDraftDecision } from '../TenantLegalDraftStatus';
import { DraftStatusSnackbar, isDraftInfoState } from '../DraftStatusSnackbar';
import { EditorSnackbarQueue } from '../../../../FormPluginEditor/EditorSnackbarQueue';
import { getEditableLanguages, parseLegalContentMap } from '../../utils/legalContentLanguages';
import type { ConsentUnavailableReason } from '../../utils/consentUnavailable';
import styles from './styles.module.scss';
import { Notify } from '../../../../Notify';

type LegalField = 'privacy' | 'imprint';

export interface AgencyLegalTextContainerProps {
    agencyData?: AgencyData;
    field: LegalField;
    saving?: boolean;
    /** Use the same collapsible document tile as platform and Träger. */
    collapsible?: boolean;
    /** Templates this Beratungsstelle's Träger forwarded (#1070): shown beside the own draft. */
    templateInbox?: AgencyTemplateInbox;
}

/** The agency-level content key differs from the department wording ("imprint" vs "impressum"). */
const AGENCY_CONTENT_KEY: Record<LegalField, string> = { privacy: 'privacy', imprint: 'impressum' };

/** The wire enum of the `kind` query parameter (ORISO-AgencyService#256). */
const VERSION_KIND: Record<LegalField, LegalTextKind> = { privacy: 'DPP', imprint: 'IMPRINT' };

const isMetaKey = (key: string) => key.includes('__');

/**
 * One legal-text editor per kind for the whole Beratungsstelle, with the Fachbereich chosen in the
 * editor's lower function bar (Figma `Admin.ORISO` 1261:52149) — replacing the previous
 * one-card-per-department deck.
 *
 * **"Alle Fachbereiche"** edits the agency-wide text, which starts from the Träger's text and is
 * what every department inherits until it publishes its own. Selecting a single Fachbereich opens a
 * **draft copy of whatever that department currently shows** — its own text if it has one, otherwise
 * the inherited one. The copy lives in the editor and is written on first save or publish, never on
 * mere selection, so browsing the departments creates nothing.
 *
 * Publishing under a Fachbereich makes that department leave the inherited text for good
 * (ADR-014 amendment 2026-07-28; the link-break happens server-side in ORISO-AgencyService#193).
 */
export const AgencyLegalTextContainer = ({
    agencyData,
    field,
    saving,
    collapsible = false,
    templateInbox,
}: AgencyLegalTextContainerProps) => {
    const { notification } = useAdminFeedback();
    const { t } = useTranslation();
    const documentLabel = t(`legal.proposal.document.${field}`);
    const { can } = useUserPermissions();
    // #609: this editor used to have no permission check at all. It is the same
    // right the Träger-level cards ask for, one rung down the ladder.
    const canEditLegalText = can(PermissionAction.Update, Resource.LegalText);
    const readOnlyReason = useLegalTextReadOnlyReason();
    const [tileOpen, setTileOpen] = useState(false);
    const [chosen, setChosen] = useState<number | typeof ALL_DEPARTMENTS>(ALL_DEPARTMENTS);
    // After adopting a template the agency-wide draft is what changed, so it is shown even where a
    // single Fachbereich is otherwise preselected; any explicit choice lifts that again.
    const [pinAgencyWide, setPinAgencyWide] = useState(false);
    const setSelected = (value: number | typeof ALL_DEPARTMENTS) => {
        setPinAgencyWide(false);
        setChosen(value);
    };
    const [draftSource, setDraftSource] = useState<'local' | 'server'>();
    const [draftActionPending, setDraftActionPending] = useState(false);
    const draftActionPendingRef = useRef(false);
    const [agencyEditorGeneration, setAgencyEditorGeneration] = useState(0);
    const [editorError, setEditorError] = useState<string>();
    // Closing the draft snackbar hides it for THIS saved version; a newer save shows it again.
    const [closedDraftSnackbar, setClosedDraftSnackbar] = useState<string | undefined>();

    const agencyId = Number(agencyData?.id);

    // Which Fachbereich has left the inherited text, per kind: the switcher marks it so an admin
    // editing the agency-wide text sees who will NOT receive the change (#583). Keyed by topicId
    // because `departments[]` and `topics[]` are separate lists on the agency read; a department
    // the admin never opened is covered, since the state comes with the agency, not with a click.
    const ownTextByTopic = useMemo(() => {
        const state = new Map<number, boolean>();
        (agencyData?.departments || []).forEach((department) => {
            const hasOwn = field === 'privacy' ? department.hasPublishedDpp : department.hasPublishedImprint;
            if (hasOwn !== undefined) {
                state.set(Number(department.topicId), hasOwn);
            }
        });
        return state;
    }, [agencyData?.departments, field]);

    const departments = useMemo(
        () =>
            (agencyData?.topics || [])
                .filter((topic) => topic.id != null)
                .map((topic) => ({
                    id: topic.id as number,
                    name: topic.name,
                    hasOwnText: ownTextByTopic.get(topic.id as number),
                })),
        [agencyData?.topics, ownTextByTopic],
    );

    const { data: userData, isLoading: isUserLoading } = useUserData();
    const agencyDraftScope =
        userData?.id != null && agencyData?.id != null
            ? `${agencyData.tenantId}:${userData.id}:agency:${agencyData.id}`
            : undefined;
    const {
        draft: agencyDraft,
        savedAt: localDraftSavedAt,
        discardDraft: discardAgencyDraft,
    } = useLegalDraft(field, agencyDraftScope, undefined, setEditorError);
    // Read whichever Fachbereich is shown: an open template needs the draft's revision to adopt, and
    // an adopted-but-unpublished draft has to stay reachable after a reload (#1724).
    const agencyDraftEnabled = canEditLegalText && agencyData !== undefined && Number.isFinite(agencyId);
    const serverDraft = useAgencyLegalDraft(agencyId, VERSION_KIND[field], agencyDraftEnabled);
    // A pending agency-wide draft must not hide behind a preselected Fachbereich (#1724).
    const agencyWideDraftPending = !!serverDraft.draft || !!agencyDraft;
    // One Fachbereich (the Caritas case): it IS the choice, so it starts selected (#1066, H4) —
    // unless an agency-wide draft is waiting to be published. Derived rather than stored, because
    // the topics and the draft arrive after the first render.
    const selected =
        chosen === ALL_DEPARTMENTS && departments.length === 1 && !pinAgencyWide && !agencyWideDraftPending
            ? departments[0].id
            : chosen;
    const isDepartment = selected !== ALL_DEPARTMENTS;
    const topicId = isDepartment ? (selected as number) : undefined;
    // "Alle Fachbereiche" stays reachable whenever it is the current view or holds a draft.
    const offerAllDepartments = agencyWideDraftPending || selected === ALL_DEPARTMENTS;

    // Tenant text is the root of the inheritance chain: Träger → Agentur → Fachbereich.
    const { data: tenantData } = useSingleTenantData({
        id: agencyData?.tenantId || '',
        enabled: Boolean(agencyData?.tenantId),
    });
    const { data: tenantAdminData } = useTenantAdminData();
    const { translate } = useTranslateLegalContent();

    // Both department queries stay mounted; the inactive one is disabled by its own `enabled` guard
    // (a non-finite topicId), so switching kinds never fires the wrong request.
    const dppQuery = useDepartmentDpp(agencyId, field === 'privacy' ? (topicId as number) : NaN);
    const imprintQuery = useDepartmentImprint(agencyId, field === 'imprint' ? (topicId as number) : NaN);
    const departmentQuery = field === 'privacy' ? dppQuery : imprintQuery;

    // The publication history follows the switcher (#812): a Fachbereich shows its own
    // versions, "Alle Fachbereiche" the agency-wide ones. Scoping the request itself —
    // rather than filtering a shared list — is what makes it impossible for one
    // department's wording to appear under another. Contract documents are untouched by
    // this: they stay tenant-scoped in `DataProcessingAgreementContainer`.
    const { data: versions = [], isError: versionsUnavailable } = useLegalTextVersions(
        isDepartment
            ? { level: 'department', agencyId, topicId: topicId as number, kind: VERSION_KIND[field] }
            : { level: 'agency', agencyId, kind: VERSION_KIND[field] },
    );

    const publishDpp = usePublishDepartmentDpp(agencyId, topicId as number);
    const publishImprint = usePublishDepartmentImprint(agencyId, topicId as number);
    const departmentPublish = field === 'privacy' ? publishDpp : publishImprint;
    // #1724: a Fachbereich draft sits beside its published text and is discarded on its own; the
    // re-read reopens the editor on the published text.
    const [discardingDepartmentDraft, setDiscardingDepartmentDraft] = useState(false);
    // Bumped after a discard so the card drops its staged edits even when the re-read text is the
    // same as before (the card is keyed on the text it shows).
    const [departmentEditorGeneration, setDepartmentEditorGeneration] = useState(0);
    const discardDepartmentDraft = async () => {
        setDiscardingDepartmentDraft(true);
        setEditorError(undefined);
        try {
            // SAFETY: the discard action is only offered on a Fachbereich's card, where topicId is its id.
            await discardDepartmentLegalDraft(agencyId, topicId as number, field);
            await departmentQuery.refetch();
            setDepartmentEditorGeneration((current) => current + 1);
        } catch {
            setEditorError(t('legal.serverDraft.discardError'));
        } finally {
            setDiscardingDepartmentDraft(false);
        }
    };

    const agencyContentKey = AGENCY_CONTENT_KEY[field];
    const traegerContent = tenantData?.content?.[agencyContentKey] as Record<string, string> | undefined;
    const agencyOwnContent = agencyData?.content?.[agencyContentKey] as Record<string, string> | undefined;
    // A language the Beratungsstelle has no visible wording for (never written, emptied to `{"de": ""}`
    // or left as an empty paragraph) is no wording of its own (#132).
    const ownWording = useMemo<Record<string, string>>(
        () =>
            Object.fromEntries(
                Object.entries(agencyOwnContent || {}).filter(
                    ([key, value]) => key.includes('__meta') || !isEmptyLegalContent(value),
                ),
            ),
        [agencyOwnContent],
    );
    const hasOwnWording = Object.keys(ownWording).some((key) => !isMetaKey(key));
    // What the public is served from this level, and therefore what the editor shows (#1724): the
    // server resolves a document all-or-nothing per level, so an agency text of its own is served
    // whole and no Träger language fills its gaps. Without an own text the Träger's applies.
    const agencyWideContent = useMemo<Record<string, string>>(
        () => (hasOwnWording ? ownWording : traegerContent || {}),
        [hasOwnWording, ownWording, traegerContent],
    );
    // Which level the agency-wide text really comes from: "Veröffentlicht" belongs to a text this
    // Beratungsstelle published itself, never to the Träger text it merely inherits (#1066, H3).
    let agencyWideStatus: DepartmentPublicationStatus | undefined;
    if (!isEmptyLegalContent(agencyOwnContent)) agencyWideStatus = 'PUBLISHED';
    else if (!isEmptyLegalContent(traegerContent)) agencyWideStatus = 'INHERITED_FROM_TRAEGER';

    const draftContextIdentity = `${agencyId}:${field}:${userData?.id ?? ''}`;
    // One object per agency × document × user session: an A→B→A switch restores the same string but
    // is a new session, while switching Fachbereich stays in the same one (same agency draft).
    const draftSessionRef = useRef({ key: draftContextIdentity });
    if (draftSessionRef.current.key !== draftContextIdentity) {
        draftSessionRef.current = { key: draftContextIdentity };
    }
    const editorContextKey = `${draftContextIdentity}:${String(selected)}`;
    const editorIdentityRef = useRef({ key: editorContextKey });
    if (editorIdentityRef.current.key !== editorContextKey) {
        editorIdentityRef.current = { key: editorContextKey };
    }
    const editorIdentity = editorIdentityRef.current;
    const setActionPending = (pending: boolean) => {
        draftActionPendingRef.current = pending;
        setDraftActionPending(pending);
    };
    useEffect(() => {
        draftActionPendingRef.current = false;
        setDraftActionPending(false);
        setEditorError(undefined);
    }, [editorIdentity]);
    const [serverBaseState, setServerBaseState] = useState<{
        identity: string;
        draft: AgencyLegalDraft | null | undefined;
        revision: string | undefined;
    }>(() => ({ identity: draftContextIdentity, draft: undefined, revision: undefined }));
    let serverBase = serverBaseState;
    if (serverBase.identity !== draftContextIdentity) {
        serverBase = { identity: draftContextIdentity, draft: undefined, revision: undefined };
        setServerBaseState(serverBase);
        setDraftSource(undefined);
    }
    // Pin both the complete snapshot and its opaque revision. A background refetch may
    // discover another writer, but it must not move the edit base and bypass a 409.
    if (agencyDraftEnabled && serverBase.draft === undefined && !serverDraft.isLoading && !serverDraft.isError) {
        serverBase = {
            identity: draftContextIdentity,
            draft: serverDraft.draft ?? null,
            revision: serverDraft.draft?.revision,
        };
        setServerBaseState(serverBase);
    }

    /**
     * A request that succeeded is not yet evidence that a policy document came back. `fetchData`
     * resolves a `204` with the raw `Response` and a JSON `null` body with `null`, and neither
     * sets `isError` — so `isSuccess` on its own would let the editor open on the INHERITED text
     * and a publish then write that text as the department's own. Same silent-overwrite class as
     * a failed read, so it is answered the same way: the payload has to be a document first.
     */
    const departmentDocument =
        isDepartment && departmentQuery.isSuccess && isLegalDocumentPayload(departmentQuery.data)
            ? departmentQuery.data
            : undefined;
    const departmentWasRead = departmentDocument !== undefined;

    const departmentContent = useMemo(
        () => parseLegalContentMap(departmentDocument?.content),
        [departmentDocument?.content],
    );

    // The draft copy: a department with no own text yet starts from what it currently shows, which
    // is the inherited agency-wide text. "Alle Fachbereiche" always edits that same agency-wide text.
    //
    // This inference is only safe once a document was actually READ. A failed request — or a
    // success that carried no document — also yields an empty map, and treating that as "has no
    // own text" would seed the editor with the inherited text; publishing would then overwrite the
    // department's real, existing text with the inherited one. That is the silent-overwrite class
    // this whole epic exists to remove, so both block the editor instead (see the branch below).
    const hasOwnText = departmentWasRead && Object.keys(departmentContent).length > 0;
    const hasLocalDraft = !isDepartment && !!agencyDraft;
    const hasServerDraft = !isDepartment && !!serverBase.draft;
    const draftCollision = hasLocalDraft && hasServerDraft;
    const sourceChosen = !draftCollision || draftSource !== undefined;
    // The agency-wide draft decision is announced as a pop-up and kept as a quiet line in the tile, so
    // closing the pop-up does not lose the open decision.
    const cardId = useId();
    const draftDecision = useDraftDecision({
        unavailable: !isDepartment && canEditLegalText && serverDraft.isError,
        conflict: !isDepartment && canEditLegalText && serverDraft.hasConflict,
        collision: !isDepartment && canEditLegalText && draftCollision && !sourceChosen,
    });
    let selectedDraft: { content: Record<string, string>; consentText?: Record<string, string> } | null | undefined =
        serverBase.draft;
    if (draftSource !== 'server' && hasLocalDraft && (!hasServerDraft || draftSource === 'local')) {
        selectedDraft = { content: agencyDraft.content, consentText: agencyDraft.consent };
    }
    // Once a draft exists it is a complete snapshot. Do not merge published keys back into it:
    // an absent language or an explicit empty consent map may be a deliberate removal.
    // A draft without any text would hide the inherited text from its editor only; every role has
    // to see the same card (#1066, H6), so an empty draft falls back to what is live.
    const draftHasText = !!selectedDraft && !isEmptyLegalContent(selectedDraft.content);
    const agencyWideSeed = sourceChosen && selectedDraft && draftHasText ? selectedDraft.content : agencyWideContent;
    let contentByLanguage = agencyWideSeed;
    if (isDepartment) {
        contentByLanguage = hasOwnText ? departmentContent : agencyWideContent;
    }
    // What an agency-wide save stores (#1724): the editor's text as it stands. The server serves a
    // stored Beratungsstelle text whole (LegalTextInheritanceResolver.fromAgency), so leaving out
    // an untouched Träger language would take that language away from visitors.

    /**
     * The consent sentence (ADR-021 decision 4) is a FIELD of the data-protection policy, never of
     * the imprint (decision 7). On the agency editor it is offered only for a concrete Fachbereich
     * (#862) — "Alle Fachbereiche" edits the agency-wide body without the consent dialog.
     *
     * `undefined` is load-bearing — it is how the card decides not to offer the consent editor,
     * which is what must happen while the switcher is on the agency-wide entry, on the imprint,
     * and while the department's policy has not been read successfully.
     *
     * What it must NOT mean is "this department has no sentence yet" (#929). A successful read
     * that omits `consentText` is the empty first-authoring state — the very state in which the
     * template chooser has to be reachable, because it is the only way to seed the first sentence.
     * Reading it as "the backend cannot store consent" hid the editor exactly where it was needed.
     * The question is therefore asked of the REQUEST (did it succeed?), not of the payload.
     */
    const departmentConsent = useMemo(
        () =>
            departmentWasRead && field === 'privacy'
                ? parseLegalContentMap(departmentDocument?.consentText)
                : undefined,
        [departmentWasRead, field, departmentDocument?.consentText],
    );
    // Inherited agency-wide sentence (Träger overlay + agency override). Used only to seed a
    // not-yet-forked Fachbereich — #862 keeps "Alle Fachbereiche" consent-free.
    const agencyWideConsent = useMemo(() => {
        const inherited = tenantData?.content?.privacyConsent;
        const own = agencyData?.content?.privacyConsent;
        if (inherited === undefined && own === undefined) {
            return undefined;
        }
        return { ...(inherited ?? {}), ...(own ?? {}) };
    }, [tenantData?.content?.privacyConsent, agencyData?.content?.privacyConsent]);
    const agencyDraftConsent =
        sourceChosen && selectedDraft ? selectedDraft.consentText ?? agencyWideConsent ?? {} : agencyWideConsent ?? {};
    /**
     * A Fachbereich that has NOT forked yet edits a draft copy of what it currently shows. The body
     * above is already seeded that way (`contentByLanguage`), and the sentence must follow the same
     * source: publishing forks the Fachbereich away from the inherited text for good (ADR-014
     * amendment), and a fork that carried the body but not its consent sentence would ship a policy
     * whose consent screen was left behind on the level above — the exact de-synchronisation
     * ADR-021 decision 4 exists to prevent.
     *
     * Once the Fachbereich HAS its own policy its stored sentence stands as it is, blank included:
     * blank means the level above still governs at runtime (decision 1), and re-seeding it here
     * would silently re-author a legal sentence nobody wrote.
     */
    /* Whether the SENTENCE is this Fachbereich's own.
       A stored sentence answers for itself, whatever the body says: the sentence is a field of the
       policy and a blank body only means the level above still governs the document TEXT
       (decision 1). Asking the body instead threw away every sentence saved against an empty
       policy — which is exactly how the first one is authored — so a saved sentence read back as
       the inherited one (#929).
       The body still settles the one case the stored map cannot: an EMPTY map is "deliberately
       blank" at a level that has already forked, and "nothing authored here yet" at one that has
       not. An omitted `consentText` and an explicit `{}` are the same value on the wire, so there
       is nothing else left to ask. */
    const hasOwnConsent = departmentConsent !== undefined && (Object.keys(departmentConsent).length > 0 || hasOwnText);
    const forkSeedsConsent = isDepartment && !hasOwnConsent && departmentConsent !== undefined;
    const consentByLanguage = useMemo(() => {
        if (field !== 'privacy' || !isDepartment) {
            return undefined;
        }
        return forkSeedsConsent ? agencyWideConsent ?? departmentConsent : departmentConsent;
    }, [field, isDepartment, forkSeedsConsent, departmentConsent, agencyWideConsent]);
    // A not-yet-forked Fachbereich shows the agency-level inheritance notice on languages it has
    // not overridden; a forked one reads its own stored sentence with no such distinction.
    const ownConsentByLanguage = forkSeedsConsent ? departmentConsent : undefined;
    const consentInheritedFrom =
        forkSeedsConsent && agencyWideConsent !== undefined ? t('legal.consent.level.agency') : undefined;
    /**
     * Why the consent editor is not on offer (#914) — the card cannot work this out from
     * `consentByLanguage === undefined` alone, because that one value carries three
     * different situations and only two of them are worth explaining:
     *
     * - no Fachbereich exists at all: the switcher does not render, the selection is stuck
     *   on the agency-wide entry, and the consent editor is unreachable for good — the case
     *   the operator disclaimer is written for;
     * - "Alle Fachbereiche" with Fachbereiche present: consent-free by decision (#862), and
     *   one click away from being editable;
     * - a Fachbereich IS selected but the backend carries no `consentText` field: an older
     *   deployment, not an admin's doing. Nothing to explain and nothing to promise, so the
     *   slot stays empty exactly as before.
     */
    const consentUnavailableReason = useMemo<ConsentUnavailableReason | undefined>(() => {
        // "No Fachbereich" is a legal claim about a specific Beratungsstelle, so it waits
        // for that record: an agency still loading also has an empty topic list.
        if (!agencyData || field !== 'privacy' || consentByLanguage !== undefined) {
            return undefined;
        }
        if (departments.length === 0) {
            return 'noDepartments';
        }
        return isDepartment ? undefined : 'allDepartments';
    }, [agencyData, field, consentByLanguage, departments.length, isDepartment]);

    const languages = useMemo(
        () => getEditableLanguages(tenantAdminData?.settings?.activeLanguages, contentByLanguage),
        [tenantAdminData?.settings?.activeLanguages, contentByLanguage],
    );

    const saveCurrentAgencyDraft = async (content: Record<string, string>, operationIdentity: { key: string }) => {
        const draftContextAtStart = draftContextIdentity;
        const draftSessionAtStart = draftSessionRef.current;
        const saved = await serverDraft.save({
            content: { ...content },
            ...(field === 'privacy' ? { consentText: { ...agencyDraftConsent } } : {}),
            ...(serverBase.revision ? { revision: serverBase.revision } : {}),
        });
        // Pin the saved revision even if the admin switched to a Fachbereich meanwhile, so the next
        // agency-wide save builds on it instead of running into a 409 against a stale base.
        if (draftSessionRef.current === draftSessionAtStart) {
            setServerBaseState((current) =>
                current.identity === draftContextAtStart
                    ? { identity: draftContextAtStart, draft: saved, revision: saved.revision }
                    : current,
            );
        }
        // No remount for a session that began after the request: it may already hold new typing,
        // which then saves on top of this revision instead of being replaced.
        if (editorIdentityRef.current !== operationIdentity) return saved;
        const localDiscarded = discardAgencyDraft();
        setDraftSource(localDiscarded ? 'server' : undefined);
        setAgencyEditorGeneration((current) => current + 1);
        notification.success({ message: t('legal.serverDraft.saved'), duration: 4 });
        return saved;
    };

    const onSave = async (content: Record<string, string>, publish: boolean, consent?: Record<string, string>) => {
        setEditorError(undefined);
        if (isDepartment) {
            // Only the policy carries a consent sentence (decision 7), and the publish call omits
            // the property entirely when the card had none to give — a backend that does not know
            // `consentText` never receives it.
            /* Say what happened. A fire-and-forget mutate left a Fachbereich save with no
               success and no failure message at all — a rejected save was indistinguishable
               from a stored one, which is why a sentence that never reached the server was
               only noticed on the next reload (#929). The agency-wide branch below has
               reported both outcomes all along. */
            const feedback = {
                onSuccess: () =>
                    notification.success({
                        message: t(publish ? 'legal.department.published' : 'legal.department.draftSaved'),
                        duration: 4,
                    }),
                onError: () => setEditorError(t('legal.department.saveError')),
            };
            if (field === 'privacy') {
                publishDpp.mutate({ content, publish, ...(consent ? { consentText: consent } : {}) }, feedback);
            } else {
                publishImprint.mutate({ content, publish }, feedback);
            }
            return;
        }
        if (draftActionPendingRef.current || serverDraft.isError || serverDraft.hasConflict || !sourceChosen) {
            return;
        }
        const operationIdentity = editorIdentity;
        setActionPending(true);
        let saved: AgencyLegalDraft;
        try {
            saved = await saveCurrentAgencyDraft(content, operationIdentity);
        } catch {
            if (editorIdentityRef.current === operationIdentity) {
                // Publishing saves first; when that fails nothing goes live, and the admin has to
                // learn that — a vanishing "draft not saved" toast read as "nothing happened".
                setEditorError(t(publish ? 'legal.serverDraft.publishSaveError' : 'legal.serverDraft.saveError'));
                setActionPending(false);
            }
            return;
        }
        if (!publish || editorIdentityRef.current !== operationIdentity) {
            if (editorIdentityRef.current === operationIdentity) setActionPending(false);
            return;
        }
        // Publishing clears the draft, and with one Fachbereich that alone can move the selection
        // to it. The admin did not navigate, so the publish still finishes: it is tied to the
        // agency × document × user session, not to the selection (#1724).
        const publishSession = draftSessionRef.current;
        try {
            // #1724: one server transaction — the agency text (with a template's consent sentence),
            // the Fachbereich texts the adoption chose to replace, the version record and the
            // draft's deletion. Nothing is left half-published for a client to clean up.
            const publication = await serverDraft.publish(saved.revision);
            if (draftSessionRef.current === publishSession) {
                setServerBaseState({ identity: draftContextIdentity, draft: null, revision: undefined });
                setDraftSource(undefined);
                setAgencyEditorGeneration((current) => current + 1);
                const released = publication?.releasedTopicIds?.length ?? 0;
                notification.success({
                    message: released
                        ? t('legal.agency.publishedReplacing', { count: released, document: documentLabel })
                        : t('legal.agency.published', { document: documentLabel }),
                    duration: 5,
                });
            }
        } catch {
            // Nothing went live. The saved draft stays, and a 409 surfaces as the draft conflict.
            if (draftSessionRef.current === publishSession) setEditorError(t('legal.serverDraft.publishError'));
        } finally {
            if (draftSessionRef.current === publishSession) setActionPending(false);
        }
    };

    const selectedDepartment = departments.find(({ id }) => id === topicId);
    // The Fachbereiche whose own text the pending agency-wide draft replaces on publish (#1724).
    const replacedOnPublish = (serverBase.draft ?? serverDraft.draft)?.replaceTopicIds;

    // The editor cannot open before the department's own text is known — seeding it with the
    // inherited text would let a publish overwrite the real one. Blanking the whole card would
    // take the switcher with it and strand the admin on a Fachbereich they cannot leave, so only
    // the editor waits.
    if (isDepartment && departmentQuery.isLoading) {
        return (
            <div className={styles.fallbackCard}>
                <Skeleton active title={false} paragraph={{ rows: 4 }} />
                <div className={styles.fallbackSwitcher} data-tour-target="legal-department">
                    <DepartmentSelect
                        departments={departments}
                        value={selected}
                        onChange={setSelected}
                        offerAll={offerAllDepartments}
                        replacedOnPublish={replacedOnPublish}
                    />
                </div>
            </div>
        );
    }

    // A department whose text could not be read must not be editable: the editor would show the
    // inherited text and publishing would replace the department's own with it. A request that
    // resolved without a document (204, JSON `null`) tells us exactly as little as a failed one,
    // so it lands here too instead of quietly opening the editor on the inherited text.
    if (isDepartment && (departmentQuery.isError || (!departmentQuery.isLoading && !departmentWasRead))) {
        return (
            <div className={styles.fallbackCard}>
                <Notify
                    quietText={t('notify.tile.notLoaded')}
                    severity="error"
                    title={t('agency.legal.department.loadError.title')}
                    actions={[
                        {
                            label: t('agency.legal.department.loadError.retry'),
                            onClick: () => departmentQuery.refetch(),
                        },
                    ]}
                >
                    {t('agency.legal.department.loadError.text', {
                        name: selectedDepartment?.name ?? '',
                    })}
                </Notify>
                <div className={styles.fallbackSwitcher} data-tour-target="legal-department">
                    <DepartmentSelect
                        departments={departments}
                        value={selected}
                        onChange={setSelected}
                        offerAll={offerAllDepartments}
                        replacedOnPublish={replacedOnPublish}
                    />
                </div>
            </div>
        );
    }

    // A Fachbereich without its own text shows the level above's, and says whose it is.
    let departmentStatus: DepartmentPublicationStatus | undefined = departmentQuery.data?.publicationStatus;
    if (!hasOwnText) {
        departmentStatus = agencyWideStatus === 'PUBLISHED' ? 'INHERITED_FROM_AGENCY' : agencyWideStatus;
    }
    const agencyDraftBlocked =
        !canEditLegalText || (!isDepartment && (serverDraft.isError || serverDraft.hasConflict || !sourceChosen));
    const discardAgencyWideDraft = async () => {
        if (draftActionPendingRef.current) return;
        const operationIdentity = editorIdentity;
        setActionPending(true);
        try {
            if (serverBase.draft && serverBase.revision) await serverDraft.discard(serverBase.revision);
            if (editorIdentityRef.current !== operationIdentity) return;
            const localDiscarded = discardAgencyDraft();
            if (editorIdentityRef.current === operationIdentity) {
                setServerBaseState({
                    identity: draftContextIdentity,
                    draft: null,
                    revision: undefined,
                });
                setDraftSource(localDiscarded ? undefined : 'local');
                setAgencyEditorGeneration((current) => current + 1);
            }
        } catch {
            if (editorIdentityRef.current === operationIdentity) {
                setEditorError(t('legal.serverDraft.discardError'));
            }
        } finally {
            if (editorIdentityRef.current === operationIdentity) setActionPending(false);
        }
    };

    const draftSnackbarKey = `draft:${serverBase.draft?.savedAt ?? ''}:${localDraftSavedAt ?? ''}`;
    const showDraftSnackbar =
        !isDepartment &&
        canEditLegalText &&
        closedDraftSnackbar !== draftSnackbarKey &&
        isDraftInfoState({
            savedAt: serverBase.draft?.savedAt,
            localSavedAt: localDraftSavedAt,
            // Answered once a source is chosen; the snackbar and its discard take over again.
            collision: draftCollision && !sourceChosen,
            unavailable: serverDraft.isError,
            conflict: serverDraft.hasConflict,
        });

    // Fachbereiche with a published text of their own, which an agency-wide text does not reach
    // (#583) — unless the adopted template is meant to replace theirs too (#1724).
    // (Plain computation: this runs after the early returns above, where no hook may follow.)
    const knownTopicIds = new Set(departments.map(({ id }) => id));
    const ownTextTopicSet = new Set(departments.filter((department) => department.hasOwnText).map(({ id }) => id));
    (templateInbox?.current?.departmentImpact?.notAffectedTopicIds ?? []).forEach((id) => {
        if (knownTopicIds.has(id) && ownTextByTopic.get(id) !== false) ownTextTopicSet.add(id);
    });
    const ownTextTopicIds = [...ownTextTopicSet].sort((a, b) => a - b);
    // With one Fachbereich there is nothing to choose: keeping its own text would leave the
    // adopted template without any effect on what the public sees (#1724, B2).
    const ownTexts =
        ownTextTopicIds.length > 0 ? { count: ownTextTopicIds.length, ask: departments.length > 1 } : undefined;

    // Replacing never loses the device-local draft: it is saved to the server first, so the archive
    // the adoption writes holds it.
    const onAdoptTemplate = async (mode: LegalProposalAdoptionMode, replaceOwnTexts = false) => {
        const proposal = templateInbox?.current;
        if (!templateInbox || !proposal || draftActionPendingRef.current) return;
        const operationIdentity = editorIdentity;
        setActionPending(true);
        try {
            let draftRevision = serverBase.revision;
            const localFirst = !!agencyDraft && (draftSource === 'local' || !serverBase.draft);
            if (mode === 'ARCHIVE_AND_REPLACE' && localFirst && agencyDraft) {
                const saved = await serverDraft.save({
                    content: { ...agencyDraft.content },
                    ...(field === 'privacy' ? { consentText: { ...(agencyDraft.consent ?? {}) } } : {}),
                    ...(serverBase.revision ? { revision: serverBase.revision } : {}),
                });
                draftRevision = saved.revision;
            }
            const adopted = await templateInbox.adopt(
                proposal,
                mode,
                mode === 'ARCHIVE_AND_REPLACE' ? draftRevision : undefined,
                replaceOwnTexts ? ownTextTopicIds : [],
            );
            discardAgencyDraft();
            setServerBaseState({ identity: draftContextIdentity, draft: adopted, revision: adopted.revision });
            setDraftSource('server');
            setActionPending(false);
            setChosen(ALL_DEPARTMENTS);
            setPinAgencyWide(true);
            setAgencyEditorGeneration((current) => current + 1);
            notification.success({ message: t('legal.proposal.adopted'), duration: 5 });
        } catch (error) {
            const conflict = error instanceof Error && error.message === 'CONFLICT';
            setEditorError(t(conflict ? 'legal.proposal.error.conflict' : 'legal.proposal.error.adopt'));
            // A draft appeared elsewhere meanwhile: re-read it, the next attempt then asks to replace it.
            if (conflict && mode === 'CREATE_IF_EMPTY') {
                await serverDraft.retry();
                setServerBaseState({ identity: draftContextIdentity, draft: undefined, revision: undefined });
            }
            if (editorIdentityRef.current === operationIdentity) setActionPending(false);
        }
    };

    const onDismissTemplate = async () => {
        const proposal = templateInbox?.current;
        if (!templateInbox || !proposal) return;
        try {
            await templateInbox.dismiss(proposal);
            notification.success({ message: t('legal.proposal.dismissed'), duration: 4 });
        } catch (error) {
            const conflict = error instanceof Error && error.message === 'CONFLICT';
            setEditorError(t(conflict ? 'legal.proposal.error.conflict' : 'legal.proposal.error.dismiss'));
        }
    };

    const withTemplates = (node: React.ReactElement) =>
        templateInbox ? (
            <LegalTemplateCompare
                proposal={templateInbox.current}
                tileOpen={collapsible ? tileOpen : undefined}
                tileTarget={collapsible ? cardId : undefined}
                onOpenTile={collapsible ? () => setTileOpen(true) : undefined}
                source="traeger"
                documentType={field}
                language={languages[0] ?? 'de'}
                hasDraft={!!serverBase.draft || !!agencyDraft}
                readOnly={!canEditLegalText}
                readOnlyReason={canEditLegalText ? undefined : t(readOnlyReason.key)}
                adoptBlockedReason={
                    serverDraft.isError ||
                    serverDraft.hasConflict ||
                    // Unanswered "browser or server draft?": replacing now would drop one of them.
                    (!!agencyDraft && !!serverBase.draft && draftSource === undefined)
                        ? t('legal.proposal.adoptBlocked.draftChoice')
                        : undefined
                }
                archives={canEditLegalText ? templateInbox.archives : undefined}
                history={templateInbox.history}
                ownTexts={ownTexts}
                onAdopt={onAdoptTemplate}
                onDismiss={onDismissTemplate}
            >
                {node}
            </LegalTemplateCompare>
        ) : (
            node
        );

    const card = (
        <DepartmentDataProtectionCard
            collapsible={collapsible}
            open={collapsible ? tileOpen : undefined}
            onOpenChange={setTileOpen}
            anchorId={cardId}
            statusSlot={
                <TenantLegalDraftStatus
                    kind={draftDecision.kind}
                    dismissed={draftDecision.dismissed}
                    onReopen={draftDecision.reopen}
                />
            }
            // Remount when the source changes, so the editor resets to it instead of keeping the
            // previous department's text in an uncontrolled TipTap instance.
            // The consent sentence is part of what the card holds, so it belongs in the identity
            // too: keyed on the body alone, a refetch that changed only the sentence left the
            // card's staged edits in place and kept showing them as if they had been stored.
            // It is the sentence the card SHOWS that counts: an unforked Fachbereich shows the
            // level above's, which its own record does not carry.
            key={`${agencyId}-${field}-${String(selected)}-${
                isDepartment
                    ? JSON.stringify([
                          departmentQuery.data?.content ?? '',
                          consentByLanguage ?? {},
                          departmentEditorGeneration,
                      ])
                    : agencyEditorGeneration
            }`}
            documentType={field}
            documentScope={isDepartment ? 'department' : 'agency'}
            departmentName={selectedDepartment?.name}
            initialContentByLanguage={contentByLanguage}
            consentByLanguage={consentByLanguage}
            consentUnavailableReason={consentUnavailableReason}
            consentInheritedFrom={consentInheritedFrom}
            ownConsentByLanguage={ownConsentByLanguage}
            languages={languages}
            publicationStatus={isDepartment ? departmentStatus : agencyWideStatus}
            draftSavedAt={(departmentDocument?.hasDraft && departmentDocument.draftSavedAt) || undefined}
            onDiscardDraft={isDepartment ? discardDepartmentDraft : undefined}
            discardingDraft={discardingDepartmentDraft}
            versions={versions}
            versionsUnavailable={versionsUnavailable}
            readOnly={agencyDraftBlocked}
            readOnlyReason={canEditLegalText ? undefined : t(readOnlyReason.key)}
            onSave={onSave}
            saving={saving || departmentPublish.isPending || draftActionPending || discardingDepartmentDraft}
            onTranslate={translate}
            departmentSlot={
                <span data-tour-target="legal-department">
                    <DepartmentSelect
                        departments={departments}
                        value={selected}
                        onChange={setSelected}
                        offerAll={offerAllDepartments}
                        replacedOnPublish={replacedOnPublish}
                        // Switching mid-save left a publish unfinished without a word, or locked the
                        // next editor in a draft collision; the switch waits for the action instead.
                        disabled={draftActionPending || departmentPublish.isPending || discardingDepartmentDraft}
                    />
                </span>
            }
            snackbarSlot={
                showDraftSnackbar && (
                    <EditorSnackbarQueue
                        items={[
                            {
                                key: draftSnackbarKey,
                                node: (
                                    <DraftStatusSnackbar
                                        documentName={documentLabel}
                                        savedAt={serverBase.draft?.savedAt}
                                        localSavedAt={draftSource === 'server' ? undefined : localDraftSavedAt}
                                        onDiscard={discardAgencyWideDraft}
                                        onClose={() => setClosedDraftSnackbar(draftSnackbarKey)}
                                        pending={draftActionPending}
                                    />
                                ),
                            },
                        ]}
                    />
                )
            }
            errorMessage={editorError}
            onCloseError={() => setEditorError(undefined)}
        />
    );
    if (isDepartment || !canEditLegalText) return withTemplates(card);
    if (!agencyDraftEnabled || serverDraft.isLoading || isUserLoading) {
        return (
            <div className={styles.fallbackCard}>
                <Skeleton active title={false} paragraph={{ rows: 4 }} />
            </div>
        );
    }
    return (
        <>
            <TenantLegalDraftNotice
                jumpTarget={collapsible ? { target: cardId, onJump: () => setTileOpen(true) } : cardId}
                dismissed={draftDecision.dismissed}
                onDismiss={draftDecision.dismiss}
                savedAt={serverBase.draft?.savedAt}
                // After choosing the server copy the editor holds it; naming the browser copy's time
                // would give the text the wrong provenance.
                localSavedAt={draftSource === 'server' ? undefined : localDraftSavedAt}
                collision={draftCollision && !sourceChosen}
                loadServer={() => {
                    if (draftActionPendingRef.current) return;
                    setDraftSource('server');
                    setAgencyEditorGeneration((current) => current + 1);
                }}
                keepLocal={() => {
                    if (draftActionPendingRef.current) return;
                    setDraftSource('local');
                    setAgencyEditorGeneration((current) => current + 1);
                }}
                unavailable={serverDraft.isError}
                retry={() => serverDraft.retry()}
                conflict={serverDraft.hasConflict}
                conflictRefreshFailed={serverDraft.conflictRefreshFailed}
                conflictRefreshing={serverDraft.conflictRefreshing}
                retryConflict={() => serverDraft.retryConflict()}
                reloadConflict={() => {
                    if (draftActionPendingRef.current) return;
                    const remote = serverDraft.conflict;
                    setServerBaseState({
                        identity: draftContextIdentity,
                        draft: remote ?? null,
                        revision: remote?.revision,
                    });
                    setDraftSource('server');
                    setAgencyEditorGeneration((current) => current + 1);
                    serverDraft.clearConflict();
                }}
                keepEditing={() => {
                    if (draftActionPendingRef.current) return;
                    // A refresh that found no draft means it is gone: keep editing from "no draft" rather than
                    // a revision the server no longer has (which would 409 again, or skip a needed DELETE).
                    const remote = serverDraft.conflict;
                    setServerBaseState((current) =>
                        remote === null
                            ? { ...current, draft: null, revision: undefined }
                            : { ...current, revision: remote?.revision ?? current.revision },
                    );
                    serverDraft.clearConflict();
                }}
                onDiscard={discardAgencyWideDraft}
                pending={draftActionPending}
                showInfo={false}
            />
            {withTemplates(card)}
        </>
    );
};

export default AgencyLegalTextContainer;
