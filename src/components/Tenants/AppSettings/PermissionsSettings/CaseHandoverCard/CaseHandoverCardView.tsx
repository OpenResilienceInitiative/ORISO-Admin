import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Skeleton } from 'antd';
import { clientPolicy, type Rule, type ChangeRule, type HandoverSettings } from './handoverPolicies';
import { ReactComponent as CaseHandoverIcon } from '../../../../../resources/img/svg/permissions/case_handover.svg';
import { Card } from '../../../../Card';
import { M3DurationField } from '../../../../M3NumberField';
import { CaseHandoverConsentPolicyControl } from '../../../../CaseHandoverConsentPolicyControl/CaseHandoverConsentPolicyControl';
import controlStyles from '../../../../PermissionPolicyControl/styles.module.scss';
import { PolicyModeLock, PermissionPolicyControl } from '../../../../PermissionPolicyControl/PermissionPolicyControl';
import type {
    CaseHandoverExplanationLevel,
    CaseHandoverReasonPolicy,
} from '../../../../../types/caseHandoverReasonPolicy';
import { CaseHandoverExplanationLevelControl } from './CaseHandoverExplanationLevelControl';
import type { CaseHandoverConsentPolicy, PolicyValue } from '../../../../../types/permissionPolicy';
import {
    buildDisplayReasons,
    DisplayReason,
    getNotificationTemplate,
    isAdviceRequestReason,
    isAdvisorConsentImplicit,
    canonicalReasonCode,
    missingTemplateLanguages,
    NOTIFICATION_LANGUAGES,
    NotificationLanguage,
    reasonTranslationKey,
    resolvedClientConsentPolicy,
    resolvedExplanationLevel,
} from './caseHandoverCardUtils';
import cardStyles from '../styles.module.scss';
import { CASE_HANDOVER_HELP } from '../tileHelpTopics';
import styles from './styles.module.scss';
import { Notify } from '../../../../Notify';
import { M3Button } from '../../../../M3Button';
import { IconButton } from '../../../../IconButton';
import { TranslateIcon } from '../../../../Journeys/TranslateIcon';

export type CaseHandoverCardViewProps = {
    policies: CaseHandoverReasonPolicy[];
    rules?: HandoverSettings['policies'];
    onChangeRule?: ChangeRule;
    isLoading: boolean;
    isSaving?: boolean;
    /** A reason-query failure never replaces independently loaded canonical master authority. */
    loadError?: string | null;
    onRetryLoad?: () => void;
    /** false = user may not edit this Träger's rules → everything read-only. */
    canEdit: boolean;
    /** Why the last save failed; the unsaved edit stays visible meanwhile. */
    saveError?: string | null;
    onRetrySave?: () => void;
    onDiscard?: () => void;
    /** No Träger in scope (platform-wide page): explain where the rules are set instead. */
    noTenant?: boolean;
    moduleEnabled: boolean;
    onClientConsentPolicyChange: (code: string, clientConsent: CaseHandoverConsentPolicy) => void;
    onNotificationTemplateChange: (code: string, language: NotificationLanguage, text: string) => void;
    onMaxAccessDurationChange: (code: string, minutes: number) => void;
    /** FE#2040; without it the explanation row is not shown. */
    onExplanationLevelChange?: (code: string, explanationLevel: CaseHandoverExplanationLevel) => void;
    policyLevel?: 'platform' | 'tenant' | 'agency';
    permissionPolicies?: Record<string, PolicyValue<boolean>>;
    pendingPolicyFields?: ReadonlySet<string>;
    openPolicyMenu?: string | null;
    onOpenPolicyMenu?: (fieldKey: string | null) => void;
    onFeaturePolicyChange?: (fieldKey: string, policy: PolicyValue<boolean>) => void;
    /**
     * ORISO-Admin#1558: rendered inside the Mailberatung tile's case-sharing choice. No tile of its
     * own, and no master switch: choosing "Fallübergabe" there is the switch.
     */
    embedded?: boolean;
    /**
     * Fills the languages of one reason that have no template yet by machine translation of the
     * German one (POST /tenantadmin/translate). Without it no translate button is shown.
     */
    onTranslateTemplates?: (code: string, previewLanguage?: NotificationLanguage) => void | Promise<string | undefined>;
    /** The reason whose templates are being translated right now. */
    translatingReason?: string | null;
};

/** Fill empty languages or review a proposed replacement before saving it. */
const TemplateTranslateAction = ({
    missing,
    hint,
    disabled,
    translating,
    previewLanguage,
    onTranslate,
    onAccept,
}: {
    missing: number;
    hint?: string;
    disabled: boolean;
    translating: boolean;
    previewLanguage?: NotificationLanguage;
    onTranslate: () => void | Promise<string | undefined>;
    onAccept: (value: string) => void;
}) => {
    const { t } = useTranslation();
    const [proposal, setProposal] = useState<string>();
    const complete = !previewLanguage && missing === 0;
    let label = t('tenants.permissions.card.caseHandover.translate.action', { count: missing });
    if (previewLanguage)
        label = t('tenants.permissions.card.caseHandover.translate.preview', {
            language: t(`language.${previewLanguage}`),
        });
    else if (complete) label = t('tenants.permissions.card.caseHandover.translate.ai');
    if (proposal) {
        return (
            <div className={styles.proposal} data-testid="case-handover-template-preview">
                <strong>{t('tenants.permissions.card.caseHandover.translate.suggestion')}</strong>
                <output lang={previewLanguage}>{proposal}</output>
                <div className={styles.translateRow}>
                    <M3Button
                        variant="tonal"
                        disabled={disabled}
                        onClick={() => {
                            setProposal(undefined);
                            onAccept(proposal);
                        }}
                    >
                        {t('tenants.permissions.card.caseHandover.translate.accept')}
                    </M3Button>
                    <M3Button variant="text" onClick={() => setProposal(undefined)}>
                        {t('tenants.permissions.card.caseHandover.translate.dismiss')}
                    </M3Button>
                </div>
            </div>
        );
    }
    return (
        <div className={styles.translateAction} aria-busy={translating} data-testid="case-handover-template-translate">
            <IconButton
                icon={<TranslateIcon />}
                size={32}
                ariaLabel={label}
                title={hint ?? label}
                disabled={translating || disabled || Boolean(hint)}
                onClick={async () => {
                    const value = await onTranslate();
                    if (value && previewLanguage) setProposal(value);
                }}
            />
        </div>
    );
};

export const CaseHandoverCardView = ({
    policies,
    rules,
    onChangeRule,
    isLoading,
    isSaving = false,
    loadError = null,
    onRetryLoad,
    canEdit: canEditTenantPolicies,
    saveError = null,
    onRetrySave,
    onDiscard,
    noTenant = false,
    moduleEnabled,
    onClientConsentPolicyChange,
    onExplanationLevelChange,
    onNotificationTemplateChange,
    onMaxAccessDurationChange,
    policyLevel = 'tenant',
    permissionPolicies,
    pendingPolicyFields,
    openPolicyMenu,
    onOpenPolicyMenu,
    onFeaturePolicyChange,
    embedded = false,
    onTranslateTemplates,
    translatingReason = null,
}: CaseHandoverCardViewProps) => {
    const { t, i18n } = useTranslation();
    const displayReasons = useMemo(() => buildDisplayReasons(policies), [policies]);
    const [activeReasonCode, setActiveReasonCode] = useState<string | null>(null);
    const templateId = useId();
    const [activeLanguage, setActiveLanguage] = useState<NotificationLanguage>(() => {
        // i18n.language can be region-qualified (e.g. "en-US"); match on the base language.
        const baseLanguage = i18n.language?.toLowerCase().split('-')[0];
        return (NOTIFICATION_LANGUAGES as string[]).includes(baseLanguage)
            ? (baseLanguage as NotificationLanguage)
            : 'de';
    });

    const [templateDrafts, setTemplateDrafts] = useState<Record<string, string>>({});
    const [localOpenPolicyMenu, setLocalOpenPolicyMenu] = useState<string | null>(null);
    const currentOpenPolicyMenu = openPolicyMenu === undefined ? localOpenPolicyMenu : openPolicyMenu;
    const setOpenPolicyMenu = onOpenPolicyMenu ?? setLocalOpenPolicyMenu;

    const activeReason: DisplayReason | null =
        displayReasons.find((reason) => reason.code === activeReasonCode) ?? displayReasons[0] ?? null;
    const activePolicy = activeReason?.policy ?? null;

    const reasonLabel = (reason: DisplayReason) => {
        const key = reasonTranslationKey(reason.code);
        const translated = t(key);
        return translated === key ? reason.policy?.label ?? reason.code : translated;
    };

    const masterSetOnTraeger = policyLevel === 'agency';
    const canEdit = canEditTenantPolicies && !masterSetOnTraeger;
    const canEditMaster = canEdit && Boolean(onFeaturePolicyChange);
    const suppliedMaster = permissionPolicies?.caseHandoverEnabled;
    const canonicalMaster =
        typeof suppliedMaster?.value === 'boolean' &&
        (suppliedMaster.mode === 'ENFORCED' || suppliedMaster.mode === 'SUGGESTED')
            ? suppliedMaster
            : undefined;
    // Legacy reason-derived display is unavailable when those reasons failed to load.
    // Malformed supplied authority must never become an invented default policy.
    const masterPolicy =
        canonicalMaster ??
        (!loadError && suppliedMaster === undefined
            ? { value: moduleEnabled, mode: 'SUGGESTED' as const, inherited: true }
            : undefined);

    const activeRule = activePolicy && rules?.reasons[activePolicy.code];
    const consent = resolvedClientConsentPolicy(activePolicy);
    const inheritedLock = (policy?: PolicyValue<unknown>) =>
        policyLevel !== 'platform' && policy?.inherited && policy.mode === 'ENFORCED';
    const blocked = (field: Rule) =>
        !activePolicy ||
        !canEdit ||
        !moduleEnabled ||
        isSaving ||
        Boolean(saveError && onDiscard) ||
        Boolean(inheritedLock(activeRule?.[field]));
    const roleBlocked = Boolean(
        activeRule?.approvalRoles.value.some((role) => role !== 'CLIENT') ||
            (inheritedLock(activeRule?.approvalRoles) && activeRule?.approvalRoles.value.includes('CLIENT')),
    );
    const ruleControl = (field: Rule, label: string) => {
        if (!activePolicy || policyLevel === 'agency') return null;
        if (!activeRule) {
            if (field !== 'clientConsent' || consent.value === 'NONE' || consent.value === 'SILENT') return null;
            return (
                <PolicyModeLock
                    label={label}
                    mode={consent.mode}
                    canSetRule={canEdit && moduleEnabled && !isSaving}
                    onToggle={(mode) => onClientConsentPolicyChange(activePolicy.code, { value: consent.value, mode })}
                />
            );
        }
        const policy = field === 'clientConsent' ? clientPolicy(activeRule) : activeRule[field];
        if (!policy) return null;
        const isLocal = policyLevel === 'tenant' && policy.inherited === false;
        const adjustableOnly = field === 'clientConsent' && (consent.value === 'NONE' || consent.value === 'SILENT');
        return (
            <span className={styles.rule}>
                {inheritedLock(policy) && (
                    <span className={controlStyles.meta}>
                        {t('tenants.permissions.card.caseHandover.platformLocked')}
                    </span>
                )}
                {!inheritedLock(policy) && adjustableOnly && (
                    <span className={controlStyles.meta}>
                        {t('tenants.permissions.card.caseHandover.adjustableOnly')}
                    </span>
                )}
                {!inheritedLock(policy) && !adjustableOnly && (
                    <PolicyModeLock
                        label={label}
                        mode={policy.mode}
                        pending={isSaving || Boolean(saveError)}
                        canSetRule={Boolean(onChangeRule && canEdit && moduleEnabled)}
                        onToggle={(mode) => onChangeRule?.(activePolicy.code, field, mode)}
                    />
                )}
                {policyLevel === 'tenant' && policy.inherited && !inheritedLock(policy) && (
                    <span className={controlStyles.meta}>{t('tenants.permissions.card.caseHandover.inherited')}</span>
                )}
                {isLocal && onChangeRule && (
                    <button
                        className={`${controlStyles.meta} ${controlStyles.modeButton}`}
                        type="button"
                        disabled={blocked(field)}
                        aria-label={`${label}: ${t('tenants.permissions.card.caseHandover.reset')}`}
                        onClick={() => onChangeRule(activePolicy.code, field, 'inherit')}
                    >
                        {t('tenants.permissions.card.caseHandover.reset')}
                    </button>
                )}
            </span>
        );
    };
    const absenceKey =
        activeReason && canonicalReasonCode(activeReason.code) === 'ASSIGNMENT_ENDED' ? 'ended' : 'absent';
    const advisorKey = activeReason && isAdvisorConsentImplicit(activeReason.code) ? 'advice' : absenceKey;
    const templateControl = ruleControl(
        'clientNotificationTemplates',
        t('tenants.permissions.card.caseHandover.systemNotification'),
    );
    const draftKey = `${activeReason?.code}|${activeLanguage}`;
    const clearTemplateDraft = () => {
        setTemplateDrafts((drafts) => {
            if (!(draftKey in drafts)) return drafts;
            const next = { ...drafts };
            delete next[draftKey];
            return next;
        });
    };
    const sourceTemplate = getNotificationTemplate(activePolicy, 'de').trim();
    const currentTemplate = getNotificationTemplate(activePolicy, activeLanguage);
    const previewLanguage = activeLanguage !== 'de' && currentTemplate.trim() ? activeLanguage : undefined;
    const missing = activePolicy ? missingTemplateLanguages(activePolicy).length : 0;
    const showTranslate = onTranslateTemplates && activePolicy && canEdit;
    let translationHint: string | undefined;
    if (showTranslate && !blocked('clientNotificationTemplates')) {
        if (!sourceTemplate) translationHint = t('tenants.permissions.card.caseHandover.translate.needsGerman');
        else if (!previewLanguage && !missing)
            translationHint = t('tenants.permissions.card.caseHandover.translate.complete');
    }
    const silent = consent.value === 'SILENT';
    const retry = onRetrySave && {
        label: t('tenants.permissions.card.caseHandover.saveFailed.retry'),
        onClick: onRetrySave,
        disabled: isSaving,
    };
    const retryActions = retry ? ([retry] as const) : undefined;
    const failureActions =
        retry && onDiscard
            ? ([
                  retry,
                  {
                      label: t('tenants.permissions.card.caseHandover.saveFailed.discard'),
                      onClick: onDiscard,
                      disabled: isSaving,
                  },
              ] as const)
            : retryActions;
    const body = (
        <>
            {!embedded && masterPolicy && (Boolean(canonicalMaster) || !isLoading || noTenant) && (
                <div className={styles.featureRow}>
                    <PermissionPolicyControl
                        featureKey="caseHandoverEnabled"
                        label={t('tenants.permissions.card.caseHandover.enabled')}
                        level={policyLevel}
                        policy={masterPolicy}
                        pending={pendingPolicyFields?.has('caseHandoverEnabled')}
                        disabled={isSaving || !canEditMaster}
                        onChange={(next) => {
                            if (!canEditMaster) return;
                            onFeaturePolicyChange?.('caseHandoverEnabled', next);
                        }}
                    />
                </div>
            )}
            {noTenant && (
                <p className={styles.helperText}>
                    {t(
                        policyLevel === 'agency'
                            ? 'tenants.permissions.card.caseHandover.noTenant'
                            : 'tenants.permissions.card.caseHandover.unavailable',
                    )}
                </p>
            )}
            {!noTenant && !canEdit && (!isLoading || loadError) && (
                <p className={styles.readOnlyNote} data-testid="case-handover-read-only-note">
                    {t('tenants.permissions.card.caseHandover.readOnlyNote')}
                </p>
            )}
            {!noTenant && loadError && (
                <Notify
                    quietText={t('notify.tile.notLoaded')}
                    title={t('notify.title.permissions')}
                    testId="case-handover-card-error"
                    severity="error"
                    actions={
                        onRetryLoad
                            ? [
                                  {
                                      label: t('tenants.permissions.card.caseHandover.saveFailed.retry'),
                                      onClick: onRetryLoad,
                                      disabled: isLoading,
                                  },
                              ]
                            : undefined
                    }
                >
                    {loadError}
                </Notify>
            )}

            {!noTenant && !loadError && isLoading && (
                <div data-testid="case-handover-card-loading">
                    <Skeleton active paragraph={{ rows: 6 }} />
                </div>
            )}
            {!noTenant && !loadError && !isLoading && (
                <>
                    {saveError && (
                        <Notify
                            title={t('notify.title.permissions')}
                            testId="case-handover-save-error"
                            severity="error"
                            actions={failureActions}
                        >
                            {saveError}
                        </Notify>
                    )}

                    <div
                        className={styles.reasonTabs}
                        role="tablist"
                        aria-label={t('tenants.permissions.card.caseHandover.reasonsAria')}
                    >
                        {displayReasons.map((reason) => {
                            const isActive = reason.code === activeReason?.code;
                            return (
                                <button
                                    key={reason.code}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    className={`${styles.reasonTab} ${isActive ? styles.reasonTabActive : ''} ${
                                        reason.isPlaceholder ? styles.reasonTabPlaceholder : ''
                                    }`}
                                    onClick={() => setActiveReasonCode(reason.code)}
                                >
                                    {reasonLabel(reason)}
                                </button>
                            );
                        })}
                    </div>

                    {activeReason && (
                        <div className={styles.consentRows}>
                            <div className={cardStyles.toggleRow}>
                                <CaseHandoverConsentPolicyControl
                                    label={t('tenants.permissions.card.caseHandover.consentClient')}
                                    policy={consent}
                                    rule={ruleControl(
                                        'clientConsent',
                                        t('tenants.permissions.card.caseHandover.consentClient'),
                                    )}
                                    allowSilent={activeRule?.clientConsent?.silent != null && !roleBlocked}
                                    level={policyLevel}
                                    open={currentOpenPolicyMenu === `clientConsent:${activeReason.code}`}
                                    pending={isSaving}
                                    disabled={blocked('clientConsent')}
                                    onOpenChange={(open) =>
                                        setOpenPolicyMenu(open ? `clientConsent:${activeReason.code}` : null)
                                    }
                                    onChange={(next) =>
                                        activePolicy && onClientConsentPolicyChange(activePolicy.code, next)
                                    }
                                />
                            </div>
                            {onExplanationLevelChange && (
                                <div className={cardStyles.toggleRow}>
                                    <CaseHandoverExplanationLevelControl
                                        label={t('tenants.permissions.card.caseHandover.explanation.label')}
                                        value={resolvedExplanationLevel(activePolicy)}
                                        rule={ruleControl(
                                            'explanationLevel',
                                            t('tenants.permissions.card.caseHandover.explanation.label'),
                                        )}
                                        open={currentOpenPolicyMenu === `explanation:${activeReason.code}`}
                                        pending={isSaving}
                                        disabled={blocked('explanationLevel')}
                                        onOpenChange={(open) =>
                                            setOpenPolicyMenu(open ? `explanation:${activeReason.code}` : null)
                                        }
                                        onChange={(next) => {
                                            setOpenPolicyMenu(null);
                                            if (activePolicy) onExplanationLevelChange(activePolicy.code, next);
                                        }}
                                    />
                                </div>
                            )}
                            {isAdviceRequestReason(activeReason.code) && (
                                <div className={`${cardStyles.toggleRow} ${styles.durationRow}`}>
                                    <div className={controlStyles.copy}>
                                        <span className={controlStyles.label}>
                                            {t('tenants.permissions.card.caseHandover.maxSessionDuration')}
                                        </span>
                                        <span className={controlStyles.supportingText}>
                                            {t('tenants.permissions.card.caseHandover.durationHint')}
                                        </span>
                                        {ruleControl(
                                            'maxAccessDurationMinutes',
                                            t('tenants.permissions.card.caseHandover.maxSessionDuration'),
                                        )}
                                    </div>
                                    <div className={styles.durationField}>
                                        <M3DurationField
                                            label={t('tenants.permissions.card.caseHandover.durationShort')}
                                            value={activePolicy?.maxAccessDurationMinutes ?? 180}
                                            readOnly={blocked('maxAccessDurationMinutes')}
                                            onChange={(minutes) => {
                                                if (
                                                    activePolicy &&
                                                    minutes !== undefined &&
                                                    !blocked('maxAccessDurationMinutes')
                                                )
                                                    onMaxAccessDurationChange(activePolicy.code, minutes);
                                            }}
                                        />
                                    </div>
                                </div>
                            )}
                            {activePolicy && (
                                <p className={styles.advisorHint}>
                                    {t(`tenants.permissions.card.caseHandover.advisor.${advisorKey}`)}
                                </p>
                            )}
                            {activeReason.isPlaceholder && (
                                <p className={styles.placeholderHint}>
                                    {t('tenants.permissions.card.caseHandover.placeholderHint')}
                                </p>
                            )}
                        </div>
                    )}
                    {silent ? (
                        <p className={styles.advisorHint}>{t('tenants.permissions.card.caseHandover.silentHint')}</p>
                    ) : (
                        <>
                            {templateControl && (
                                <div className={styles.templateHeader}>
                                    <span className={controlStyles.label}>
                                        {t('tenants.permissions.card.caseHandover.systemNotification')}
                                    </span>
                                    {templateControl}
                                </div>
                            )}
                            <div className={styles.languageRow}>
                                <div
                                    className={styles.languageChips}
                                    role="tablist"
                                    aria-label={t('tenants.permissions.card.caseHandover.languagesAria')}
                                >
                                    {NOTIFICATION_LANGUAGES.map((language) => {
                                        const isActive = language === activeLanguage;
                                        return (
                                            <button
                                                key={language}
                                                type="button"
                                                role="tab"
                                                aria-selected={isActive}
                                                id={`${templateId}-${language}`}
                                                aria-controls={templateId}
                                                tabIndex={isActive ? 0 : -1}
                                                onKeyDown={(event) => {
                                                    const count = NOTIFICATION_LANGUAGES.length;
                                                    const index = NOTIFICATION_LANGUAGES.indexOf(language);
                                                    const target = new Map([
                                                        ['Home', 0],
                                                        ['End', count - 1],
                                                        ['ArrowRight', (index + 1) % count],
                                                        ['ArrowLeft', (index - 1 + count) % count],
                                                    ]).get(event.key);
                                                    if (target === undefined) return;
                                                    event.preventDefault();
                                                    const selected = NOTIFICATION_LANGUAGES[target];
                                                    setActiveLanguage(selected);
                                                    document.getElementById(`${templateId}-${selected}`)?.focus();
                                                }}
                                                className={`${styles.languageChip} ${
                                                    isActive ? styles.languageChipActive : ''
                                                }`}
                                                onClick={() => setActiveLanguage(language)}
                                            >
                                                {t(`language.${language}`)}
                                            </button>
                                        );
                                    })}
                                </div>

                                {showTranslate && (
                                    <TemplateTranslateAction
                                        key={JSON.stringify([
                                            activePolicy.code,
                                            activeLanguage,
                                            sourceTemplate,
                                            currentTemplate,
                                        ])}
                                        missing={missing}
                                        hint={translationHint}
                                        previewLanguage={previewLanguage}
                                        disabled={blocked('clientNotificationTemplates')}
                                        translating={translatingReason === activePolicy.code}
                                        onTranslate={() => onTranslateTemplates(activePolicy.code, previewLanguage)}
                                        onAccept={(value) => {
                                            clearTemplateDraft();
                                            onNotificationTemplateChange(activePolicy.code, activeLanguage, value);
                                        }}
                                    />
                                )}
                            </div>
                            {activeReason &&
                                (() => {
                                    const value = templateDrafts[draftKey] ?? currentTemplate;
                                    const editable = !blocked('clientNotificationTemplates');
                                    const commitDraft = () => {
                                        const draft = templateDrafts[draftKey];
                                        if (draft === undefined) return;
                                        if (draft.trim() !== currentTemplate.trim()) {
                                            if (!editable) return;
                                            onNotificationTemplateChange(activeReason.code, activeLanguage, draft);
                                        }
                                        clearTemplateDraft();
                                    };
                                    const fieldLabel = `${t(
                                        'tenants.permissions.card.caseHandover.systemNotification',
                                    )} (${t(`language.${activeLanguage}`)})`;
                                    return (
                                        <div
                                            className={styles.notificationField}
                                            id={templateId}
                                            role="tabpanel"
                                            aria-labelledby={`${templateId}-${activeLanguage}`}
                                        >
                                            <span className={styles.notificationFieldLabel}>
                                                {templateControl
                                                    ? t(`language.${activeLanguage}`)
                                                    : t('tenants.permissions.card.caseHandover.systemNotification')}
                                            </span>
                                            <textarea
                                                className={styles.notificationFieldInput}
                                                value={value}
                                                rows={3}
                                                readOnly={!editable}
                                                aria-label={fieldLabel}
                                                data-testid="case-handover-template-input"
                                                onChange={(event) =>
                                                    setTemplateDrafts((drafts) => ({
                                                        ...drafts,
                                                        [draftKey]: event.target.value,
                                                    }))
                                                }
                                                onBlur={commitDraft}
                                            />
                                        </div>
                                    );
                                })()}

                            <p className={styles.templateHintBelow}>
                                {t(
                                    blocked('clientNotificationTemplates')
                                        ? 'tenants.permissions.card.caseHandover.readHint'
                                        : 'tenants.permissions.card.caseHandover.templateHint',
                                    {
                                        newAdvisor: '{{newAdvisor}}',
                                    },
                                )}
                                {sourceTemplate.includes('{{duration}}') && ' '}
                                {sourceTemplate.includes('{{duration}}') &&
                                    t('tenants.permissions.card.caseHandover.translate.duration', {
                                        duration: '{{duration}}',
                                    })}
                                {translationHint && ` ${translationHint}`}
                            </p>
                        </>
                    )}
                </>
            )}
        </>
    );

    if (embedded) {
        return (
            <div className={styles.embedded} data-testid="case-handover-settings">
                {body}
            </div>
        );
    }

    return (
        <Card
            dataTestId="case-handover-card"
            headerIcon={<CaseHandoverIcon width={40} height={40} />}
            titleKey="tenants.permissions.card.caseHandover.title"
            help={CASE_HANDOVER_HELP}
        >
            {body}
        </Card>
    );
};
