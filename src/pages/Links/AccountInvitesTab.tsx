import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDebounce } from 'use-debounce';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { useAdminFeedback } from '../../hooks/useAdminFeedback';
import {
    acceptBaseUrlForRole,
    type CreateAccountInviteRequest,
    type SendAccountInviteRequest,
    AccountInviteDTO,
    AccountInviteTargetRole,
    createAccountInvite,
    InviteEmailTemplateDTO,
    InviteEmailTemplateKind,
    listInviteEmailTemplates,
    resendAccountInvite,
    deleteAccountInvite,
    updateAccountInviteTopicPermission,
} from '../../api/accountInvites/accountInvites';
import { addConsultantRole, changeAccountInviteRole } from '../../api/accountInvites/inviteRoles';
import { searchTenantData } from '../../api/tenant/searchTenantData';
import getAgencyDataById, { AgencyAccessError } from '../../api/agency/getAgencyById';
import { findInviteTenant } from '../../api/tenant/findInviteTenant';
import { isActiveDeleteDate } from '../../utils/deleteDate';
import {
    agencyTopicPermission,
    searchInviteAgencies,
    type InviteAgencyHit,
} from '../../api/agency/searchInviteAgencies';
import { resolveInviteViewerScope } from '../../constants/linksAccess';
import { Modal } from '../../components/Modal';
import { Notify } from '../../components/Notify';
import { GlobalSearchBar } from '../../components/GlobalSearch/GlobalSearchBar';
import { parseUserAuthInfo } from '../../utils/parseUserAuthInfo';
import parseJwt from '../../utils/parseJWT';
import { getAccessTokenForRequests } from '../../api/auth/auth';
import { useUserRoles } from '../../hooks/useUserRoles.hook';
import type { ParseInviteCsvResult } from './csv/parseInviteCsv';
import { EmailTemplatesDialog } from './EmailTemplatesDialog';
import { InviteComposer, type InviteSendMode, type InviteSubmitOutcome } from './InviteComposer';
import { InviteCsvImportModal, type InviteCsvCreateOutcome, type InviteCsvCreateRow } from './InviteCsvImportModal';
import { InviteProgressBoard } from './inviteProgress/InviteProgressBoard';
import { useInvitePanelCollapsed } from './InvitePanel';
import { useInviteMoreMenu, type InviteBulkProps, type InviteCsvProps } from './inviteToolbarParts';
import { DpaConfirmationDialog, type HeldDpaConfirmation } from './DpaConfirmationDialog';
import { isHeldConfirmation } from './inviteProgress/DpaConfirmationChip';
import { useDpaConfirmations } from './useDpaConfirmations';
import { SelfAssignDialog, type SelfAssignTopic } from './SelfAssignDialog';
import type { InviteRole, InviteViewerScope, TopicPermission } from './inviteModel';
import { explainInviteError, type InviteErrorContext } from './explainInviteError';
import { findStoredCsvInvite, toCreateInviteRequest } from './inviteRequest';
import { isBulkSelectable, type InviteTab } from './inviteRules';
import { useInviteBulk } from './useInviteBulk';
import { INITIAL_INVITE_QUERY, useInviteList, type InviteListQuery } from './useInviteList';
import { useInviteTemplateRecents } from './inviteTemplateRecents';
import type { IdUnitOption } from '../../components/IdAllocationField';
import styles from './styles.module.scss';

interface AccountInvitesTabProps {
    targetRole: AccountInviteTargetRole;
    templateKind: InviteEmailTemplateKind;
    includeAgencyField?: boolean;
}

/** Topics of an agency for the self-assignment dialog (AgencyService admin detail). */
const loadAgencyDetail = async (agencyId: number) => {
    const response = await getAgencyDataById(String(agencyId));
    // eslint-disable-next-line no-underscore-dangle -- HAL envelope, same as removeEmbedded
    return response?._embedded ?? response;
};

// A typed agency number counts only if that agency exists and is not deleted.
const findInviteAgency = async (agencyId: number): Promise<IdUnitOption | null> => {
    try {
        const agency = await loadAgencyDetail(agencyId);
        if (agency?.id == null || !isActiveDeleteDate(agency.deleteDate)) return null;
        return {
            id: Number(agency.id),
            name: agency.name ?? undefined,
            tenantId: agency.tenantId != null ? Number(agency.tenantId) : undefined,
            tenantName: agency.tenantName ?? undefined,
            topicPermission: agencyTopicPermission(agency),
        };
    } catch (error) {
        if (error instanceof AgencyAccessError) return null;
        throw error;
    }
};

const loadAgencyTopicPermission = async (agencyId: number) => agencyTopicPermission(await loadAgencyDetail(agencyId));

const loadAgencyTopics = async (agencyId: number): Promise<SelfAssignTopic[]> => {
    const agency = await loadAgencyDetail(agencyId);
    return (agency?.topics ?? [])
        .map((topic: { id?: number | string; name?: string }) => ({ id: Number(topic?.id), name: topic?.name ?? '' }))
        .filter((topic: SelfAssignTopic) => Number.isFinite(topic.id));
};

export const AccountInvitesTab = ({ targetRole, templateKind, includeAgencyField = false }: AccountInvitesTabProps) => {
    const { message } = useAdminFeedback();
    const { t } = useTranslation();
    const [templates, setTemplates] = useState<InviteEmailTemplateDTO[]>([]);
    const [selectedTemplateId, setSelectedTemplateId] = useState<number | undefined>();
    const auth = parseJwt(getAccessTokenForRequests() ?? '');
    const { ids: recentTemplateIds, remember: rememberTemplate } = useInviteTemplateRecents(
        typeof auth?.sub === 'string' && typeof auth?.iss === 'string'
            ? { subject: auth.sub, issuer: auth.iss }
            : undefined,
        templateKind,
    );
    const selectTemplate = (id: number) => {
        rememberTemplate(id);
        setSelectedTemplateId(id);
    };
    const [generatedLinks, setGeneratedLinks] = useState<Record<number, string>>({});
    const [submitting, setSubmitting] = useState(false);
    const [templatesDialogView, setTemplatesDialogView] = useState<'list' | 'create' | null>(null);
    // "Neu aus „X"" (#746): source template the create view prefills from.
    const [createFromTemplateId, setCreateFromTemplateId] = useState<number | undefined>();
    // CSV import (#315): parse result + the send mode captured when the file was picked.
    const [csvImport, setCsvImport] = useState<{
        result: ParseInviteCsvResult;
        sendMode: InviteSendMode;
    } | null>(null);
    // undefined = closed; `{}` = open without a preset agency.
    const [selfAssign, setSelfAssign] = useState<{ agency?: IdUnitOption } | undefined>();
    const [topicSavingIds, setTopicSavingIds] = useState<number[]>([]);
    const [roleSavingIds, setRoleSavingIds] = useState<number[]>([]);
    const [listQuery, setListQuery] = useState<InviteListQuery>(INITIAL_INVITE_QUERY);
    const [listRequest] = useDebounce(listQuery, 250);
    const searchQuery = listQuery.query;
    const setSearchQuery = useCallback((query: string) => {
        setListQuery((current) => ({ ...current, query, page: 1 }));
    }, []);

    // tenantId is a STRING in the JWT: "0" (platform admin) is truthy, so only > 0 is a real own Träger.
    const jwtTenantId = Number(parseUserAuthInfo().tenantId);
    const currentTenantId = Number.isFinite(jwtTenantId) && jwtTenantId > 0 ? jwtTenantId : undefined;
    const { isSuperAdmin, hasRole } = useUserRoles();
    const isTenantInvite = targetRole === 'TENANT_ADMIN';
    // On the Träger tab a Träger admin only invites into their own Träger; the composer locks it.
    const viewerScope: InviteViewerScope = resolveInviteViewerScope({ isSuperAdmin, hasRole });
    const isAgencyViewer = viewerScope === 'agency';
    const tab: InviteTab = isTenantInvite ? 'tenant' : 'counsellor';
    const {
        invites,
        setInvites,
        tileCounts,
        totalElements,
        loading: listLoading,
        error: loadError,
        reload: loadInvites,
    } = useInviteList(tab, viewerScope, listRequest);
    const loading = listLoading || listRequest !== listQuery;
    // ORISO-Admin#1624: only the platform admin sees and releases held contract confirmations.
    const {
        byInvite: dpaConfirmations,
        loadError: dpaConfirmationsError,
        reload: reloadDpaConfirmations,
    } = useDpaConfirmations(invites, isTenantInvite && viewerScope === 'platform');
    const [heldConfirmation, setHeldConfirmation] = useState<HeldDpaConfirmation>();
    // A send can finish after its dialog was dismissed: it only touches its own dialog, never a newer one.
    const replaceHeldConfirmation = (id: number, next?: HeldDpaConfirmation) =>
        setHeldConfirmation((shown) => (shown?.id === id ? next : shown));
    const onConfirmationSent = (id: number) => {
        replaceHeldConfirmation(id);
        message.success(t('links.dpaConfirmation.sent', 'Bestätigung gesendet'));
        reloadDpaConfirmations();
    };
    const onConfirmationFailed = async (id: number) => {
        const latest = await reloadDpaConfirmations();
        if (!latest) return;
        const current = latest.find((confirmation) => confirmation.id === id);
        if (current && isHeldConfirmation(current)) {
            replaceHeldConfirmation(id, current);
            return;
        }
        replaceHeldConfirmation(id);
        message.info(
            t(
                'links.dpaConfirmation.error.conflict',
                'Die Bestätigung kann gerade nicht gesendet werden: Sie ist inzwischen erledigt oder konnte nicht geprüft werden. Der Stand wurde neu geladen.',
            ),
        );
    };

    // The backend scopes the agency search per role, so an empty query returns
    // exactly the agency admin's own agencies.
    const [ownAgencies, setOwnAgencies] = useState<InviteAgencyHit[]>([]);
    const [ownAgencyTotal, setOwnAgencyTotal] = useState(0);
    useEffect(() => {
        if (!isAgencyViewer) return undefined;
        let cancelled = false;
        searchInviteAgencies('', currentTenantId)
            .then(({ hits, total }) => {
                if (cancelled) return;
                setOwnAgencies(hits);
                setOwnAgencyTotal(total);
            })
            .catch(() => {
                // The field stays a scoped pick; the backend still refuses foreign agencies.
            });
        return () => {
            cancelled = true;
        };
    }, [isAgencyViewer, currentTenantId]);
    const ownAgency = useMemo<IdUnitOption | undefined>(
        () =>
            ownAgencies.length === 1 && ownAgencyTotal <= 1
                ? { id: ownAgencies[0].id, name: ownAgencies[0].name }
                : undefined,
        [ownAgencies, ownAgencyTotal],
    );
    const knownOwnTenantName = ownAgencies.find((agency) => agency.tenantName)?.tenantName;
    const [resolvedOwnTenant, setResolvedOwnTenant] = useState<IdUnitOption>();
    useEffect(() => {
        // Agency viewers resolve their own units in the scoped agency search above.
        if (currentTenantId == null || isAgencyViewer || knownOwnTenantName) return undefined;
        let cancelled = false;
        findInviteTenant(currentTenantId).then((tenant) => {
            if (!cancelled) setResolvedOwnTenant(tenant ?? undefined);
        });
        return () => {
            cancelled = true;
        };
    }, [currentTenantId, isAgencyViewer, knownOwnTenantName]);
    const ownTenantName =
        knownOwnTenantName ??
        (resolvedOwnTenant && resolvedOwnTenant.id === currentTenantId ? resolvedOwnTenant.name : undefined);

    const activeTemplates = useMemo(() => templates.filter((template) => template.active), [templates]);

    const templateLoadGeneration = useRef(0);
    const loadTemplates = useCallback(() => {
        templateLoadGeneration.current += 1;
        const generation = templateLoadGeneration.current;
        listInviteEmailTemplates(templateKind)
            .then((loadedTemplates) => {
                if (generation === templateLoadGeneration.current) setTemplates(loadedTemplates);
            })
            .catch(() => {
                if (generation === templateLoadGeneration.current)
                    message.error(t('links.accountInvites.templatesLoadFailed', 'Could not load templates'));
            });
    }, [templateKind, t]);

    useEffect(() => {
        loadTemplates();
        return () => {
            // Requests from a previous scope/unmounted tab cannot replace current templates.
            templateLoadGeneration.current += 1;
        };
    }, [loadTemplates]);

    // After a template is created/edited in the dialog, refresh the picker — and if it
    // is a newly created, active template of this tab's kind, preselect it right away.
    // The saved template is merged into local state immediately so the split button can
    // show its name even before the refetch lands (or if that refetch fails).
    const onTemplateChanged = useCallback(
        (template: InviteEmailTemplateDTO) => {
            if (template.kind === templateKind) {
                setTemplates((current) => [...current.filter((existing) => existing.id !== template.id), template]);
                if (template.active) {
                    setSelectedTemplateId(template.id);
                } else {
                    setSelectedTemplateId((current) => (current === template.id ? undefined : current));
                }
            }
            loadTemplates();
        },
        [loadTemplates, templateKind],
    );

    const onTemplateDeleted = useCallback(
        (id: number) => {
            setTemplates((current) => current.filter((template) => template.id !== id));
            setSelectedTemplateId((current) => (current === id ? undefined : current));
            loadTemplates();
        },
        [loadTemplates],
    );

    useEffect(() => {
        if (activeTemplates.length === 1) {
            setSelectedTemplateId(activeTemplates[0].id);
        }
    }, [activeTemplates]);

    const copyLink = useCallback(
        (url?: string) => {
            if (!url) {
                message.info(
                    t('links.accountInvites.linkOnlyAfterSend', 'Invite link is only visible after send/resend.'),
                );
                return;
            }
            navigator.clipboard
                .writeText(url)
                .then(() => message.success(t('links.copied', 'Link copied')))
                .catch(() => message.error(t('links.copyFailed', 'Copy failed')));
        },
        [t],
    );

    const rememberGeneratedLink = useCallback((invite: AccountInviteDTO) => {
        if (!invite.acceptUrl) return;
        setGeneratedLinks((current) => ({ ...current, [invite.id]: invite.acceptUrl as string }));
    }, []);

    const explain = useCallback(
        (error: unknown, action: InviteErrorContext['action'], role: AccountInviteTargetRole = targetRole) =>
            explainInviteError(error, { t, action, role, idKind: isTenantInvite ? 'tenant' : 'agency' }),
        [isTenantInvite, targetRole, t],
    );
    const bulk = useInviteBulk({
        invites,
        selectionScope: JSON.stringify([tab, viewerScope, searchQuery.trim(), listQuery.phase]),
        reload: loadInvites,
        explain,
        rememberGeneratedLink,
    });

    // The platform admin picks an existing Träger by name.
    const searchTenantsForPicker = useCallback(async (query: string, page = 1) => {
        const perPage = 10;
        const response = await searchTenantData({ search: query, perPage, page });
        const total = Number(response.total ?? 0);
        return {
            units: (response.data ?? [])
                .filter((tenant) => tenant.id != null && Number(tenant.id) > 0)
                .map((tenant) => ({ id: Number(tenant.id), name: tenant.name ?? undefined })),
            hasMore: page * perPage < total,
            total,
        };
    }, []);

    const searchAgenciesForPicker = useCallback(
        async (
            query: string,
            { tenantId, page = 1, signal }: { tenantId?: number; page?: number; signal?: AbortSignal },
        ) => {
            const result = await searchInviteAgencies(query, tenantId, page, signal);
            return {
                units: result.hits.map(
                    ({ id, name, topics, tenantId: agencyTenantId, tenantName, topicPermission }) => ({
                        id,
                        name,
                        topics,
                        tenantId: agencyTenantId,
                        tenantName,
                        topicPermission,
                    }),
                ),
                hasMore: result.hasMore,
                page: result.page,
                total: result.total,
            };
        },
        [],
    );

    // Stable identity: the field restarts its search whenever this function changes.
    const searchOwnTenantAgencies = useCallback(
        (query: string, page?: number, signal?: AbortSignal) =>
            searchAgenciesForPicker(query, { tenantId: currentTenantId, page, signal }),
        [searchAgenciesForPicker, currentTenantId],
    );

    const onCreate = useCallback(
        async (request: CreateAccountInviteRequest): Promise<InviteSubmitOutcome> => {
            setSubmitting(true);
            try {
                const created = await createAccountInvite(request);
                rememberGeneratedLink(created);
                if (created?.inviteStatus === 'WAITING_FOR_UNIT') {
                    // Stored, not sent: say when it will go out, naming the unit it waits for.
                    message.info(
                        created.waitingForUnit === 'TENANT'
                            ? t(
                                  'links.accountInvites.createdWaitingTenant',
                                  'Einladung vorgemerkt: Sie geht automatisch raus, sobald der Träger angelegt ist.',
                              )
                            : t(
                                  'links.accountInvites.createdWaiting',
                                  'Einladung vorgemerkt: Sie geht automatisch raus, sobald die Beratungsstelle angelegt ist.',
                              ),
                    );
                } else {
                    message.success(
                        request.templateId != null
                            ? t('links.accountInvites.created', 'Invite sent')
                            : t('links.accountInvites.createdNoEmail', 'Recipient created without sending an email'),
                    );
                }
                await loadInvites();
                return created ?? true;
            } catch (error) {
                const explained = await explain(error, 'create', request.targetRole);
                // The composer marks a taken address inline and keeps the row.
                if (explained.emailTaken) return 'emailTaken';
                message.error(explained.message);
                // A failed mail may or may not have kept the invite: reload rather than guess.
                if (explained.smtp) await loadInvites();
                return false;
            } finally {
                setSubmitting(false);
            }
        },
        [explain, isTenantInvite, loadInvites, rememberGeneratedLink, t],
    );

    // One row of the CSV batch. Uses the send mode captured at file-pick time:
    // direct = with templateId (falling back to the single active template, like
    // resend), create-only = without. Rejections propagate — the modal marks the
    // row (409 = id collision) instead of aborting the batch.
    const createCsvInvite = useCallback(
        async (row: InviteCsvCreateRow): Promise<InviteCsvCreateOutcome | undefined> => {
            if (!csvImport) return undefined;
            const created = await createAccountInvite(
                toCreateInviteRequest(
                    { kind: 'csv', ...row },
                    {
                        tab,
                        viewer: viewerScope,
                        sendMode: csvImport.sendMode,
                        ownTenantId: currentTenantId,
                        fallbackTemplateId: selectedTemplateId ?? activeTemplates[0]?.id,
                    },
                ),
            );
            return {
                inviteId: created?.id,
                allocatedId: isTenantInvite ? created?.tenantId ?? undefined : created?.agencyId ?? undefined,
                waiting: created?.inviteStatus === 'WAITING_FOR_UNIT',
                noUnitAdmin: created?.queueProblem === 'NO_UNIT_ADMIN',
            };
        },
        [activeTemplates, csvImport, currentTenantId, isTenantInvite, selectedTemplateId, viewerScope],
    );

    // Optimistic: the chip shows the new level at once; a failed save puts the old one back.
    const onTopicPermissionChange = useCallback(
        async (invite: AccountInviteDTO, topicPermission: TopicPermission) => {
            const previous = invite.topicPermission;
            const setRowPermission = (value: AccountInviteDTO['topicPermission'], patch?: AccountInviteDTO) =>
                setInvites((current) =>
                    current.map((row) => (row.id === invite.id ? { ...row, ...patch, topicPermission: value } : row)),
                );
            setRowPermission(topicPermission);
            setTopicSavingIds((ids) => [...ids, invite.id]);
            try {
                const updated = await updateAccountInviteTopicPermission(invite.id, topicPermission);
                setRowPermission(topicPermission, updated);
                message.success(t('links.accountInvites.topicPermissionSaved', 'Themen-Berechtigung gespeichert'));
            } catch (error) {
                setRowPermission(previous);
                message.error((await explain(error, 'topicPermission', invite.targetRole)).message);
            } finally {
                setTopicSavingIds((ids) => ids.filter((id) => id !== invite.id));
            }
        },
        [explain, t],
    );

    const onResend = useCallback(
        async (invite: AccountInviteDTO) => {
            let request: SendAccountInviteRequest | undefined;
            if (invite.onboardingPurpose !== 'EXISTING_ACCOUNT_SETUP') {
                const templateId = selectedTemplateId ?? activeTemplates[0]?.id;
                if (!templateId) {
                    message.error(t('links.accountInvites.templateRequired', 'Select a template first.'));
                    return;
                }
                request = { acceptBaseUrl: acceptBaseUrlForRole(invite.targetRole), templateId };
            }
            try {
                const resent = await resendAccountInvite(invite.id, request);
                rememberGeneratedLink(resent);
                message.success(t('links.accountInvites.resent', 'Invite resent'));
                await loadInvites();
            } catch (error) {
                const explained = await explain(error, 'resend', invite.targetRole);
                message.error(explained.message);
                if (explained.smtp) await loadInvites();
            }
        },
        [activeTemplates, explain, loadInvites, rememberGeneratedLink, selectedTemplateId, t],
    );

    // The role-change pop-up outlives this render: its "Erneut senden" must use the template picked later.
    const onResendRef = useRef(onResend);
    onResendRef.current = onResend;

    // The search may change while a DELETE runs: the reload must load the list shown by then.
    const loadInvitesRef = useRef(loadInvites);
    loadInvitesRef.current = loadInvites;

    // ORISO-Admin#1522: delete asks first; an open invite's link stops working at once.
    const [deleteTarget, setDeleteTarget] = useState<AccountInviteDTO>();
    const onDelete = useCallback((invite: AccountInviteDTO) => setDeleteTarget(invite), []);
    const { setSelectedIds: setBulkSelectedIds } = bulk;
    const deleteConfirmed = useCallback(async () => {
        const invite = deleteTarget;
        setDeleteTarget(undefined);
        if (!invite) return;
        try {
            await deleteAccountInvite(invite.id);
        } catch {
            message.error(t('links.accountInvites.deleteFailed', 'Einladung konnte nicht gelöscht werden'));
            return;
        }
        // A deleted invite is no bulk target any more; a failed delete keeps the selection.
        setBulkSelectedIds((ids) => ids.filter((id) => id !== invite.id));
        message.success(t('links.accountInvites.deleted', 'Einladung gelöscht'));
        await loadInvitesRef.current();
    }, [deleteTarget, setBulkSelectedIds, t]);

    const withRoleSaving = useCallback(async (inviteId: number, run: () => Promise<void>) => {
        setRoleSavingIds((ids) => [...ids, inviteId]);
        try {
            await run();
        } finally {
            setRoleSavingIds((ids) => ids.filter((id) => id !== inviteId));
        }
    }, []);

    const onRoleChange = useCallback(
        (invite: AccountInviteDTO, role: InviteRole) =>
            withRoleSaving(invite.id, async () => {
                if (role === 'TENANT_ADMIN') return;
                try {
                    const updated = await changeAccountInviteRole(invite.id, { targetRole: role });
                    // A role change can move other rows of the same new unit through the queue.
                    await loadInvites();
                    if (invite.inviteStatus !== 'EMAIL_SENT') {
                        message.success(t('links.accountInvites.roleChanged', 'Rolle geändert.'));
                        return;
                    }
                    // The link stays valid, but the mail already sent named the old role: offer, never force, a resend.
                    const key = `role-changed-${invite.id}`;
                    message.notify({
                        key,
                        severity: 'success',
                        message: t(
                            'links.accountInvites.roleChangedMailOutdated',
                            'Rolle geändert. Die Einladungs-Mail nennt noch die alte Rolle.',
                        ),
                        action: {
                            label: t('links.accountInvites.resendAfterRoleChange', 'Erneut senden'),
                            onClick: () => onResendRef.current(updated ?? invite),
                        },
                    });
                } catch (error) {
                    message.error((await explain(error, 'roleChange', role)).message);
                }
            }),
        [explain, loadInvites, t, withRoleSaving],
    );

    const onRoleAdd = useCallback(
        (invite: AccountInviteDTO, role: InviteRole) =>
            withRoleSaving(invite.id, async () => {
                if (role !== 'AGENCY_ADMIN' || !invite.provisionedUserId) return;
                // Until the next load brings the account's roles, show the added one at once.
                const markGranted = () =>
                    setInvites((current) =>
                        current.map((row) =>
                            row.id === invite.id
                                ? {
                                      ...row,
                                      accountRoles: [...new Set([...(row.accountRoles ?? ['COUNSELLOR']), role])],
                                  }
                                : row,
                        ),
                    );
                try {
                    await addConsultantRole(invite.provisionedUserId, {
                        role,
                        agencyId: invite.agencyId ?? undefined,
                    });
                    markGranted();
                    message.success(t('links.accountInvites.roleAdded', '„auch BST-Admin“ hinzugefügt.'));
                } catch (error) {
                    const explained = await explain(error, 'roleAdd', role);
                    if (explained.reason === 'ROLE_ALREADY_GRANTED') markGranted();
                    message.error(explained.message);
                }
            }),
        [explain, setInvites, t, withRoleSaving],
    );

    // The CSV import sits in the table card's ⋮ menu but imports with the card's send mode.
    const [composerSendMode, setComposerSendMode] = useState<InviteSendMode>('direct');
    const [panelCollapsed, setPanelCollapsed] = useInvitePanelCollapsed(targetRole);
    let csvBlockedReason: string | undefined;
    if (isAgencyViewer) {
        csvBlockedReason = t(
            'links.csvImport.blockedAgencyAdmin',
            'Nur Plattform- und Träger-Admins: Eine Datei kann Rollen und neue Beratungsstellen enthalten.',
        );
    } else if (isTenantInvite && !isSuperAdmin) {
        csvBlockedReason = t(
            'links.csvImport.blockedTenantTab',
            'Nur Plattform-Admins: Eine Datei kann neue Träger enthalten.',
        );
    }
    const csvProps: InviteCsvProps = {
        onParsed: (result, sendMode) => setCsvImport({ result, sendMode }),
        blockedReason: csvBlockedReason,
    };
    const bulkProps: InviteBulkProps = {
        count: bulk.selectedInvites.length,
        requiresTemplate: bulk.requiresTemplate,
        onSend: () => bulk.send(selectedTemplateId),
        onClear: () => bulk.setSelectedIds([]),
        onDeleteSelected: () => bulk.setConfirmDeleteOpen(true),
    };
    const moreMenu = useInviteMoreMenu({
        tab,
        csv: csvProps,
        bulk: bulkProps,
        sendMode: composerSendMode,
        selectedTemplate: activeTemplates.find((template) => template.id === selectedTemplateId),
    });

    // Empty-state CTA: the card IS the invite entry point — open it if folded, bring it into view, focus its first field.
    const composerRef = useRef<HTMLDivElement>(null);
    const focusComposer = useCallback(() => {
        setPanelCollapsed(false);
        // The folded rail has no inputs: wait one frame for the card to render.
        window.requestAnimationFrame(() => {
            composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            composerRef.current?.querySelector<HTMLInputElement>('input:not([type="hidden"])')?.focus({
                preventScroll: true,
            });
        });
    }, [setPanelCollapsed]);

    return (
        <div className={styles.invitesPage}>
            {moreMenu.csvInput}
            <div className={styles.invitesRow}>
                <div ref={composerRef} className={styles.invitesPanel}>
                    <InviteComposer
                        layout="panel"
                        panelCollapsed={panelCollapsed}
                        onPanelCollapsedChange={setPanelCollapsed}
                        onSendModeChange={setComposerSendMode}
                        tab={tab}
                        persistKey={targetRole}
                        viewer={{
                            scope: viewerScope,
                            ownTenant:
                                currentTenantId != null ? { id: currentTenantId, name: ownTenantName } : undefined,
                            ownAgency,
                        }}
                        clients={{
                            searchTenants: !isTenantInvite && isSuperAdmin ? searchTenantsForPicker : undefined,
                            searchAgencies: includeAgencyField ? searchAgenciesForPicker : undefined,
                            resolveTenant: findInviteTenant,
                            resolveAgency: findInviteAgency,
                            loadAgencyTopicPermission,
                        }}
                        templates={{
                            list: templates,
                            selectedId: selectedTemplateId,
                            recentIds: recentTemplateIds,
                            onSelect: selectTemplate,
                            onManage: (intent) => {
                                setCreateFromTemplateId(undefined);
                                setTemplatesDialogView(intent === 'create' ? 'create' : 'list');
                            },
                            onCreateFrom: (templateId) => {
                                setCreateFromTemplateId(templateId);
                                setTemplatesDialogView('create');
                            },
                        }}
                        bulk={bulkProps}
                        submitting={submitting || bulk.running}
                        onSelfAssign={isTenantInvite ? undefined : (agency) => setSelfAssign({ agency })}
                        onSubmit={onCreate}
                    />
                </div>
                <div className={styles.invitesBoard}>
                    {dpaConfirmationsError === 'forbidden' && (
                        <Notify severity="error" causeKey="links:dpa-confirmations">
                            {t(
                                'links.dpaConfirmation.error.noAccess',
                                'Sie haben keinen Zugriff auf die Bestätigungen der Vertragsunterlagen.',
                            )}
                        </Notify>
                    )}
                    {dpaConfirmationsError === 'failed' && (
                        <Notify
                            severity="error"
                            causeKey="links:dpa-confirmations"
                            actions={[{ label: t('notify.retry'), onClick: () => reloadDpaConfirmations() }]}
                        >
                            {t(
                                'links.dpaConfirmation.error.load',
                                'Die Bestätigungen der Vertragsunterlagen konnten nicht geladen werden.',
                            )}
                        </Notify>
                    )}
                    {bulk.selectedInvites.length > 0 && (
                        <div className={styles.selectionCount} role="status">
                            {t('links.bulk.selectedCount', '{{count}} ausgewählt', {
                                count: bulk.selectedInvites.length,
                            })}
                        </div>
                    )}
                    <InviteProgressBoard
                        invites={invites}
                        loading={loading}
                        error={loadError}
                        onRetry={() => {
                            loadInvites();
                        }}
                        searchQuery={searchQuery}
                        serverList={{
                            page: listQuery.page,
                            pageSize: listQuery.pageSize,
                            total: totalElements,
                            filter: listQuery.phase,
                            sort: listQuery.sort,
                            onPageChange: (page) => setListQuery((current) => ({ ...current, page })),
                            onPageSizeChange: (pageSize) =>
                                setListQuery((current) => ({ ...current, pageSize, page: 1 })),
                            onFilterChange: (phase) => setListQuery((current) => ({ ...current, phase, page: 1 })),
                            onSortChange: (sort) => setListQuery((current) => ({ ...current, sort, page: 1 })),
                        }}
                        toolbarSearch={
                            <GlobalSearchBar
                                variant="pill"
                                defaultExpanded
                                clearable
                                inputType="search"
                                value={searchQuery}
                                searchPlaceholder={t(
                                    'links.inviteProgress.searchPlaceholder',
                                    'Einladungen durchsuchen',
                                )}
                                onSearchChange={setSearchQuery}
                            />
                        }
                        toolbarActions={moreMenu.moreButton}
                        targetRole={targetRole}
                        selectedIds={bulk.selectedIds}
                        onSelectionChange={bulk.setSelectedIds}
                        isRowSelectable={isBulkSelectable}
                        selectionDisabled={bulk.running || loading}
                        onResend={onResend}
                        onCopyLink={(invite) => copyLink(generatedLinks[invite.id] ?? invite.acceptUrl)}
                        onDelete={onDelete}
                        onInviteCta={isTenantInvite && isAgencyViewer ? undefined : focusComposer}
                        onTopicPermissionChange={isTenantInvite ? undefined : onTopicPermissionChange}
                        topicPermissionSavingIds={topicSavingIds}
                        viewerScope={viewerScope}
                        onRoleChange={isTenantInvite ? undefined : onRoleChange}
                        onRoleAdd={isTenantInvite ? undefined : onRoleAdd}
                        roleSavingIds={roleSavingIds}
                        dpaConfirmations={dpaConfirmations}
                        onDpaConfirmationOpen={setHeldConfirmation}
                        tileCounts={tileCounts}
                    />
                </div>
            </div>
            {selfAssign && (
                <SelfAssignDialog
                    initialAgency={selfAssign.agency}
                    searchAgencies={searchOwnTenantAgencies}
                    loadAgencyTopics={loadAgencyTopics}
                    onClose={() => setSelfAssign(undefined)}
                    onAssigned={() => loadInvites()}
                />
            )}
            {heldConfirmation && (
                <DpaConfirmationDialog
                    confirmation={heldConfirmation}
                    onSent={() => onConfirmationSent(heldConfirmation.id)}
                    onFailed={() => onConfirmationFailed(heldConfirmation.id)}
                    onClose={() => setHeldConfirmation(undefined)}
                />
            )}
            {deleteTarget && (
                <Modal
                    titleKey="links.accountInvites.deleteConfirmTitle"
                    icon={<DeleteOutlineOutlinedIcon />}
                    contentKey="links.accountInvites.deleteConfirmBody"
                    contentKeyOptions={{ email: deleteTarget.recipientEmail }}
                    okLabelKey="links.accountInvites.deleteConfirmOk"
                    cancelLabelKey="links.bulk.deleteConfirmCancel"
                    onConfirm={deleteConfirmed}
                    onClose={() => setDeleteTarget(undefined)}
                />
            )}
            {bulk.confirmDeleteOpen && (
                <Modal
                    titleKey="links.bulk.deleteConfirmTitle"
                    icon={<DeleteOutlineOutlinedIcon />}
                    contentKey="links.bulk.deleteConfirmBody"
                    contentKeyOptions={{ count: bulk.selectedInvites.length }}
                    okLabelKey="links.bulk.deleteConfirmOk"
                    cancelLabelKey="links.bulk.deleteConfirmCancel"
                    onConfirm={bulk.deleteConfirmed}
                    onClose={() => bulk.setConfirmDeleteOpen(false)}
                />
            )}
            {csvImport && (
                <InviteCsvImportModal
                    createInvite={createCsvInvite}
                    invites={invites}
                    idKind={isTenantInvite ? 'tenant' : 'agency'}
                    tabRole={targetRole === 'TENANT_ADMIN' ? 'TENANT_ADMIN' : 'COUNSELLOR'}
                    templates={activeTemplates}
                    viewerScope={viewerScope}
                    ownTenantKnown={currentTenantId != null}
                    parseResult={csvImport.result}
                    recoverStoredInvite={findStoredCsvInvite}
                    onClose={() => setCsvImport(null)}
                    onCreated={() => loadInvites()}
                />
            )}
            {templatesDialogView && (
                <EmailTemplatesDialog
                    initialView={templatesDialogView}
                    initialTemplateId={templatesDialogView === 'create' ? createFromTemplateId : undefined}
                    selectedTemplateId={selectedTemplateId}
                    templateKind={templateKind}
                    onClose={() => {
                        setTemplatesDialogView(null);
                        setCreateFromTemplateId(undefined);
                    }}
                    onChanged={onTemplateChanged}
                    onDeleted={onTemplateDeleted}
                    // Picking in the overview selects for the composer and closes
                    // the dialog; create/edit stay inside the dialog itself.
                    onSelect={(template) => {
                        selectTemplate(template.id);
                        setTemplatesDialogView(null);
                    }}
                />
            )}
        </div>
    );
};

export const TenantInvitesTab = () => <AccountInvitesTab targetRole="TENANT_ADMIN" templateKind="TENANT_INVITE" />;

export const CounsellorInvitesTab = () => (
    <AccountInvitesTab targetRole="COUNSELLOR" templateKind="COUNSELLOR_INVITE" includeAgencyField />
);
