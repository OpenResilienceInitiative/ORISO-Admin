import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    ReasonPolicySaveFailure,
    reasonPolicySaveFailure,
    useCaseHandoverReasonPoliciesData,
    useCaseHandoverReasonPoliciesMutation,
} from '../../../../../hooks/useCaseHandoverReasonPolicies';
import { useUserPermissions } from '../../../../../hooks/useUserPermission';
import { useUserRoles } from '../../../../../hooks/useUserRoles.hook';
import { canEditCaseHandoverReasonPolicies } from '../../../../../constants/caseHandoverAccess';
import type {
    CaseHandoverExplanationLevel,
    CaseHandoverReasonPolicy,
} from '../../../../../types/caseHandoverReasonPolicy';
import type { CaseHandoverConsentPolicy, PolicyValue } from '../../../../../types/permissionPolicy';
import {
    applyClientConsentPolicy,
    applyExplanationLevel,
    applyMaxAccessDuration,
    applyNotificationTemplate,
    applyNotificationTemplates,
    getNotificationTemplate,
    isHandoverModuleEnabled,
    missingTemplateLanguages,
    NotificationLanguage,
    protectPlaceholders,
    restorePlaceholders,
    TEMPLATE_SOURCE_LANGUAGE,
} from './caseHandoverCardUtils';
import { CaseHandoverCardView } from './CaseHandoverCardView';
import { translateLegalTexts } from '../../../../../api/tenant/translation';
import { snackbar } from '../../../../Snackbar';
import { getTranslationErrorKey } from '../../../LegalSettings/utils/translationErrors';

import { changeRule, toRows, type Rule, type HandoverSettings, type ChangeRule } from './handoverPolicies';

function withPendingReason(
    current: HandoverSettings['policies'] | undefined,
    draft: HandoverSettings['policies'] | undefined,
) {
    return draft ? { reasons: { ...current?.reasons, ...draft.reasons } } : current;
}

export type CaseHandoverCardProps = {
    handover?: HandoverSettings;
    onPendingChange?: (pending: boolean) => void;
    /** The Träger whose rules are shown and saved; undefined on the platform-wide page. */
    tenantId?: number;
    /** The Träger is not known yet (its agency is loading): show loading, not "no Träger". */
    tenantPending?: boolean;
    policyLevel?: 'platform' | 'tenant' | 'agency';
    permissionPolicies?: Record<string, PolicyValue<boolean>>;
    pendingPolicyFields?: ReadonlySet<string>;
    openPolicyMenu?: string | null;
    onOpenPolicyMenu?: (fieldKey: string | null) => void;
    onFeaturePolicyChange?: (fieldKey: string, policy: PolicyValue<boolean>) => void;
    /** Inside the Mailberatung tile's case-sharing choice instead of a tile of its own (#1558). */
    embedded?: boolean;
};

export const CaseHandoverCard = ({
    handover,
    onPendingChange,
    tenantId,
    tenantPending = false,
    policyLevel,
    permissionPolicies,
    pendingPolicyFields,
    openPolicyMenu,
    onOpenPolicyMenu,
    onFeaturePolicyChange,
    embedded,
}: CaseHandoverCardProps = {}) => {
    const { t } = useTranslation();
    const { can } = useUserPermissions();
    const { isSuperAdmin } = useUserRoles();
    const canEdit =
        policyLevel === 'platform'
            ? isSuperAdmin
            : policyLevel !== 'agency' && canEditCaseHandoverReasonPolicies(isSuperAdmin, can);

    const { data, isLoading, isError, refetch } = useCaseHandoverReasonPoliciesData(
        handover || policyLevel === 'platform' ? undefined : tenantId,
    );
    const updateReasonPolicies = useCaseHandoverReasonPoliciesMutation(tenantId);

    // Local mirror so toggles respond immediately; server refetch re-syncs it.
    const [legacyPolicies, setPolicies] = useState<CaseHandoverReasonPolicy[]>([]);
    useEffect(() => {
        if (Array.isArray(data)) {
            setPolicies(data);
        }
    }, [data]);

    const [draft, setDraft] = useState<HandoverSettings['policies']>();
    const [saving, setSaving] = useState(false);
    const currentRules = handover?.policies;
    const rules = useMemo(() => withPendingReason(currentRules, draft), [currentRules, draft]);
    const policies = useMemo(() => (rules ? toRows(rules) : legacyPolicies), [rules, legacyPolicies]);

    // A failed save keeps the edit on screen and says so; no silent rollback (FE#1725).
    const [saveFailure, setSaveFailure] = useState<ReasonPolicySaveFailure | null>(null);

    const moduleEnabled = useMemo(
        () => permissionPolicies?.caseHandoverEnabled?.value ?? isHandoverModuleEnabled(policies),
        [permissionPolicies, policies],
    );

    const saveRules = useCallback(
        async (next: HandoverSettings['policies']) => {
            if (!canEdit || !handover?.save || saving) return false;
            setSaving(true);
            setDraft(next);
            setSaveFailure(null);
            try {
                await handover.save(next);
                setDraft(undefined);
                snackbar.success({ content: t('caseHandoverLogs.policy.saveSuccess'), duration: 3 });
                return true;
            } catch (error) {
                setSaveFailure(reasonPolicySaveFailure(error));
                return false;
            } finally {
                setSaving(false);
            }
        },
        [canEdit, handover, saving, t],
    );
    const setRule: ChangeRule = (code, field, change) => {
        if (rules) saveRules(changeRule(rules, code, field, change));
    };

    const persist = useCallback(
        (nextPolicies: CaseHandoverReasonPolicy[], code?: string, field?: Rule) => {
            if (rules) {
                if (code && field)
                    return saveRules(
                        changeRule(
                            rules,
                            code,
                            field,
                            'edit',
                            nextPolicies.find((row) => row.code === code),
                        ),
                    );
                return false;
            }
            if (!canEdit) return false;
            setPolicies(nextPolicies);
            setSaveFailure(null);
            return new Promise<boolean>((resolve) => {
                updateReasonPolicies.mutate(
                    nextPolicies.map((policy) => ({
                        ...policy,
                        policyAuthority: policy.policyAuthority === '' ? null : policy.policyAuthority,
                    })),
                    {
                        onSuccess: () => resolve(true),
                        onError: (error) => {
                            setSaveFailure(reasonPolicySaveFailure(error));
                            resolve(false);
                        },
                    },
                );
            });
        },
        [canEdit, updateReasonPolicies, rules, saveRules],
    );

    const handleRetrySave = () => (draft ? saveRules(draft) : persist(policies));

    const handleClientConsentPolicyChange = useCallback(
        (code: string, clientConsent: CaseHandoverConsentPolicy) =>
            persist(applyClientConsentPolicy(policies, code, clientConsent), code, 'clientConsent'),
        [persist, policies],
    );

    const handleExplanationLevelChange = useCallback(
        (code: string, explanationLevel: CaseHandoverExplanationLevel) =>
            persist(applyExplanationLevel(policies, code, explanationLevel), code, 'explanationLevel'),
        [persist, policies],
    );

    const handleNotificationTemplateChange = useCallback(
        (code: string, language: NotificationLanguage, text: string) =>
            persist(applyNotificationTemplate(policies, code, language, text), code, 'clientNotificationTemplates'),
        [persist, policies],
    );

    const [translatingReason, setTranslatingReason] = useState<string | null>(null);

    // A model switch would unmount the card and lose a draft or a pending error.
    const pending = Boolean(draft || saving || translatingReason || updateReasonPolicies.isPending || saveFailure);
    useEffect(() => {
        onPendingChange?.(pending);
        return () => onPendingChange?.(false);
    }, [pending, onPendingChange]);

    /** Existing translations need a preview. Only missing languages may be filled directly. */
    const handleTranslateTemplates = useCallback(
        async (code: string, previewLanguage?: NotificationLanguage) => {
            const policy = policies.find((candidate) => candidate.code === code) ?? null;
            const source = getNotificationTemplate(policy, TEMPLATE_SOURCE_LANGUAGE).trim();
            const targets = previewLanguage ? [previewLanguage] : missingTemplateLanguages(policy);
            if (!source || targets.length === 0) return undefined;
            setTranslatingReason(code);
            try {
                const response = await translateLegalTexts({
                    sourceLang: TEMPLATE_SOURCE_LANGUAGE,
                    targetLangs: [...targets],
                    texts: { template: protectPlaceholders(source) },
                });
                const texts: Partial<Record<NotificationLanguage, string>> = {};
                targets.forEach((language) => {
                    const translated = response.translations?.[language]?.template;
                    const restored = translated ? restorePlaceholders(translated, source) : undefined;
                    if (restored) texts[language] = restored;
                });
                const filled = Object.keys(texts).length;
                if (previewLanguage) {
                    const preview = texts[previewLanguage];
                    if (!preview)
                        snackbar.warning({ title: t('tenants.permissions.card.caseHandover.translate.invalid') });
                    return preview;
                }
                if (filled > 0) {
                    const saved = await persist(
                        applyNotificationTemplates(policies, code, texts),
                        code,
                        'clientNotificationTemplates',
                    );
                    if (saved === false) return undefined;
                }
                if (filled < targets.length) {
                    snackbar.warning({
                        title: t('tenants.permissions.card.caseHandover.translate.partial', {
                            filled,
                            total: targets.length,
                            newAdvisor: '{{newAdvisor}}',
                        }),
                    });
                } else {
                    snackbar.success(t('tenants.permissions.card.caseHandover.translate.done', { count: filled }));
                }
            } catch (error) {
                snackbar.error({
                    title: t('tenants.permissions.card.caseHandover.translate.failed'),
                    description: t(getTranslationErrorKey(error)),
                });
            } finally {
                setTranslatingReason(null);
            }
            return undefined;
        },
        [persist, policies, t],
    );

    const handleMaxAccessDurationChange = useCallback(
        (code: string, minutes: number) =>
            persist(applyMaxAccessDuration(policies, code, minutes), code, 'maxAccessDurationMinutes'),
        [persist, policies],
    );

    return (
        <CaseHandoverCardView
            policies={policies}
            loadError={isError ? t('error.loading') : null}
            onRetryLoad={() => refetch()}
            isLoading={tenantPending || isLoading}
            isSaving={saving || updateReasonPolicies.isPending || Boolean(translatingReason)}
            rules={rules}
            onChangeRule={rules && canEdit ? setRule : undefined}
            canEdit={canEdit}
            noTenant={!rules && !tenantPending && !(typeof tenantId === 'number' && tenantId > 0)}
            saveError={saveFailure ? t(`tenants.permissions.card.caseHandover.saveFailed.${saveFailure}`) : null}
            onRetrySave={handleRetrySave}
            onDiscard={
                saveFailure && (draft || (!rules && Array.isArray(data)))
                    ? () => {
                          if (draft) setDraft(undefined);
                          else if (Array.isArray(data)) setPolicies(data);
                          setSaveFailure(null);
                      }
                    : undefined
            }
            moduleEnabled={moduleEnabled}
            onClientConsentPolicyChange={handleClientConsentPolicyChange}
            onExplanationLevelChange={handleExplanationLevelChange}
            onNotificationTemplateChange={handleNotificationTemplateChange}
            onMaxAccessDurationChange={handleMaxAccessDurationChange}
            policyLevel={policyLevel}
            permissionPolicies={tenantPending ? undefined : permissionPolicies}
            pendingPolicyFields={pendingPolicyFields}
            openPolicyMenu={openPolicyMenu}
            onOpenPolicyMenu={onOpenPolicyMenu}
            onFeaturePolicyChange={onFeaturePolicyChange}
            embedded={embedded}
            onTranslateTemplates={canEdit ? handleTranslateTemplates : undefined}
            translatingReason={translatingReason}
        />
    );
};
