import { Form, Skeleton, type FormInstance } from 'antd';
import { useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CollapsibleTile } from '../../../CollapsibleTile';
import { TileHelpButton } from '../../../TileHelp';
import { CardGrid } from '../../../CardGrid';
import { CardEditable } from '../../../CardEditable';
import { APP_ONLY_HINT_KEY, CHAT_TYPE_CARDS } from './chatTypeCards';
import { AskerPermissionsCard } from './AskerPermissionsCard';
import { CaseHandoverCard } from './CaseHandoverCard';
import { CaseSharingSection } from './CaseSharingSection';
import { TileSections } from '../../../TileSections';
import { SectionHelp } from './SectionHelp';
import { PermissionsIntro } from './PermissionsIntro';
import { SideChatsSection, supervisionSummaryKey, teamSideChatSummaryKey } from './SideChatsSection';
import { SUPERVISION_MASTER, TEAM_CHAT_MASTER } from './traegerFunctions';
import { TEAM_FUNCTIONS } from '../../../TeamFunctions';
import {
    GROUP_CHAT_UMBRELLA,
    affectsCalls,
    callsAllowed,
    groupChatUmbrellaUpdate,
    isGroupChatMaster,
    tileOffersCalls,
    type CallsPermission,
} from './derivedLegacySettings';
import { HintText } from '../../../HintText';
import type { CaseSharingMode } from './CaseSharingSection/caseSharingMode';
import { DirectInviteSection } from './DirectInviteSection';
import { GuestAccountModeSection } from './GuestAccountModeSection';
import { OPTION_ICONS } from './optionIcons';
import { PolicyOptionCard } from './PolicyOptionCard';
import { ASKER_HELP, CONVERSATION_HELP, GUEST_ACCOUNT_HELP } from './tileHelpTopics';
import { askerAccountHelp, CHAT_TYPE_HELP, directInviteHelp } from './help';
import { PermissionPolicyControl } from '../../../PermissionPolicyControl/PermissionPolicyControl';
import { RecipientScopeControl, type RecipientScopeControlProps } from './RecipientScope/RecipientScopeControl';
import { CalendarCard, type CalendarCardProps } from './Calendar/CalendarCard';
import {
    type EffectivePolicy,
    isHiddenByLockAbove,
    isSubToggleDisabled,
    permissionPolicySource,
    resolvePermissionPolicy,
} from './permissionsSettingsUtils';

import { syncMasterChildTogglesInForm } from './permissionsToggleLogic';
import { runtimeConfig } from '../../../../config/runtimeConfig';
import type {
    ChatTypeCardDef,
    ChatTypeCardKey,
    ChatTypeParticipantToggle,
    PermissionToggleCapability,
    ToggleAfterChangeHandler,
} from './types';
import type { PolicyValue } from '../../../../types/permissionPolicy';
import { TRAEGER_UNAVAILABLE_ATTRIBUTE } from './traegerUnavailable';
import styles from './styles.module.scss';

/**
 * Own value that differs from a suggestion from above reads "Eigene Auswahl · Vorschlag: an/aus"
 * (TenantService#363). Every other source ("Vorschlag von oben") stays unsaid; the lock still reads
 * "Anpassbar" or "Vorgabe", and the card says what the feature does (#1558, Frank 2026-11-18).
 */
const conflictHintKey = (policy: EffectivePolicy) => {
    if (permissionPolicySource(policy) !== 'own' || policy.suggestedValue === undefined) return null;
    if (policy.suggestedValue === policy.value) return null;
    return policy.suggestedValue ? 'ownSuggestedOn' : 'ownSuggestedOff';
};

/** What a participant setting means for the person it concerns; channels differ by audience. */
const participantDescriptionKey = (audience: 'asker' | 'consultant', labelKey: string) =>
    `tenants.permissions.participantDescription.${audience}.${labelKey.split('.').at(-1)}`;

/** "tenants.permissions.feature.audioCalls" → its one-sentence description, if the feature has one. */
const featureDescriptionKey = (labelKey: string) =>
    labelKey.startsWith('tenants.permissions.feature.')
        ? `tenants.permissions.featureDescription.${labelKey.split('.').at(-1)}`
        : null;

/**
 * Reason a toggle cannot control anything in this environment, or `null` when
 * it can (ORISO-Admin#734).
 *
 * The AI media check is the only such capability today: it needs a deployed
 * content scanner and a signed zero-retention sub-processor agreement. Until
 * both exist the switch would move without changing any behaviour, which
 * misleads QA and the client — so it is disabled and says why.
 */
const unavailableCapabilityHintKey = (capability: PermissionToggleCapability | undefined): string | null => {
    if (capability === 'mediaAiScan' && !runtimeConfig.mediaAiScanAvailable) {
        return 'tenants.permissions.feature.mediaAiScanUnavailable';
    }
    return null;
};

// Long tiles get width instead of height, so a short neighbour is not stretched into an empty field.
// #1558: the internal group chats tile holds important settings too, so it no longer sits in a narrow column.
const TILE_SPAN: Partial<Record<ChatTypeCardKey, 2 | 3>> = { oneOnOne: 3, liveChat: 3, group: 3, groupInternal: 3 };

export type PermissionsSettingsViewProps = {
    tenantId: string;
    /** Träger whose case-handover rules the card shows; none on the platform-wide page. */
    caseHandoverTenantId?: number;
    /** The Träger is still being resolved (centre page): the card waits instead of saying "none". */
    caseHandoverTenantPending?: boolean;
    /**
     * ORISO-Admin#1558: case handover, team counselling or neither as one choice on the Mailberatung
     * tile; the separate handover tile goes. Without it the page keeps the separate tile.
     */
    caseSharing?: {
        /** The choice and whether it is a requirement below; undefined while loading. */
        policy: PolicyValue<CaseSharingMode> | undefined;
        onChange?: (policy: PolicyValue<CaseSharingMode>) => void;
        /** The choice is held by another level; says which. */
        disabledReason?: string;
        bothActive?: boolean;
    };
    /**
     * Name of a conversation type when the platform renamed it (ADR-036 decision 21, #1551);
     * without one the shipped name is shown.
     */
    typeNames?: Partial<Record<ChatTypeCardKey, string>>;
    /** Set: clicking a tile's icon opens the dialog for its name and icon (platform admin only). */
    onEditTypeAppearance?: (cardKey: ChatTypeCardKey) => void;
    /** Centre page: AgencyService does not store channel switches, so they are the Träger's, read-only. */
    channelsSetOnTraeger?: boolean;
    /** The Träger's channel policies shown when `channelsSetOnTraeger`. */
    traegerChannelPolicies?: Record<string, PolicyValue<boolean>>;
    /** Read state of `traegerChannelPolicies`: pending shows a loader, error says they could not be loaded. */
    traegerChannelPoliciesStatus?: 'pending' | 'error' | 'success';
    excludeCardKeys?: Array<ChatTypeCardKey>;
    isLoading: boolean;
    initialValues: Record<string, unknown>;
    formStateKey: string;
    restrictedFields: Set<string>;
    onToggleUpdate: ToggleAfterChangeHandler;
    policyLevel?: 'platform' | 'tenant' | 'agency';
    permissionPolicies?: Record<string, PolicyValue<boolean>>;
    /** Values this level stored itself; they win over a suggestion from above (TenantService#363). */
    ownSettings?: Record<string, unknown>;
    pendingPolicyFields?: ReadonlySet<string>;
    onPolicyChange?: (fieldKey: string, policy: PolicyValue<boolean>) => void;
    /** Several fields that only make sense together, saved as one request (e.g. the guest account type). */
    onPoliciesChange?: (changes: Record<string, PolicyValue<boolean>>) => void;
    /** Centre page: the Träger's policies for "Direkteinladung erlauben" (a Träger "off" wins). */
    traegerDirectInvitePolicies?: Record<string, PolicyValue<boolean>>;
    /** "Who can be picked" for internal group chats; none on the agency page (the setting is per Träger). */
    recipientScope?: Omit<RecipientScopeControlProps, 'level' | 'disabled'>;
    /** Calendar visibility (ADR-032); like the group-chat scope it is per Träger, so none on the agency page. */
    calendar?: Omit<CalendarCardProps, 'level'>;
    /** The links that open a live chat; shown on the live-chat tile (ORISO-Admin#1321). */
    liveChatLinks?: ReactNode;
    /** The way into the journeys of a conversation type, shown on its tile (ADR-036 amendment). */
    renderJourneys?: (cardKey: ChatTypeCardKey) => ReactNode;
    /**
     * Träger page only, where the former "Anrufe" switch was offered: the Träger's
     * `isVideoCallAllowed`, which follows the call switches of the tiles. Without it the page cannot
     * write the value and says nothing about it (ORISO-TenantService#380).
     */
    callsPermission?: CallsPermission;
};

export const PermissionsSettingsView = ({
    tenantId,
    caseHandoverTenantId,
    caseHandoverTenantPending = false,
    caseSharing,
    typeNames,
    onEditTypeAppearance,
    channelsSetOnTraeger = false,
    traegerChannelPolicies,
    traegerChannelPoliciesStatus = 'success',
    excludeCardKeys,
    isLoading,
    initialValues,
    formStateKey,
    restrictedFields,
    onToggleUpdate,
    policyLevel = 'tenant',
    permissionPolicies,
    ownSettings,
    pendingPolicyFields,
    onPolicyChange,
    onPoliciesChange,
    recipientScope,
    calendar,
    traegerDirectInvitePolicies,
    liveChatLinks,
    renderJourneys,
    callsPermission,
}: PermissionsSettingsViewProps) => {
    const { t } = useTranslation();
    const cardsToRender = excludeCardKeys?.length
        ? CHAT_TYPE_CARDS.filter((card) => !excludeCardKeys.includes(card.key))
        : CHAT_TYPE_CARDS;

    // FE#1725: advice-seeker channel switches of tiles hidden on this page stay on the asker card
    // (not where they are the Träger's, read-only).
    const hiddenTileChannelToggles = channelsSetOnTraeger
        ? []
        : CHAT_TYPE_CARDS.filter(
              (card) => !cardsToRender.includes(card) && card.notifications?.audience === 'asker',
          ).flatMap((card) =>
              (card.notifications?.toggles ?? []).map((toggle) => ({
                  field: toggle.setting,
                  labelKey: toggle.fallbackLabelKey ?? toggle.labelKey,
                  defaultValue: toggle.defaultValue,
              })),
          );

    // Without a Träger the handover tile holds one switch and a sentence; its rules need the room.
    // #1558: the account settings are a section of the Mailberatung tile; only without that tile do
    // they keep a tile of their own.
    const askerInMailTile = cardsToRender.some((card) => card.key === 'oneOnOne');
    const showsHandoverRules = caseHandoverTenantPending || Boolean(caseHandoverTenantId);

    const policyFor = useCallback(
        (fieldKey: string, currentValue: unknown): PolicyValue<boolean> =>
            resolvePermissionPolicy(
                permissionPolicies,
                fieldKey,
                currentValue,
                restrictedFields,
                ownSettings?.[fieldKey],
            ),
        [permissionPolicies, restrictedFields, ownSettings],
    );
    const policyPending = useCallback(
        (fieldKey: string) => pendingPolicyFields?.has(fieldKey) === true,
        [pendingPolicyFields],
    );

    const applyPolicy = useCallback(
        (fieldKey: string, next: PolicyValue<boolean>, form: FormInstance) => {
            const fieldPath = ['settings', fieldKey];
            form.setFieldValue(fieldPath, next.value);
            syncMasterChildTogglesInForm(form, fieldPath, next.value);
            const currentFormData = form.getFieldsValue(true);
            if (onPolicyChange) {
                onPolicyChange(fieldKey, next);
                return;
            }
            onToggleUpdate(fieldPath, next.value, currentFormData);
        },
        [onPolicyChange, onToggleUpdate],
    );

    /**
     * ORISO-Admin#1577: a tile change also keeps the two older switches the counselling app still
     * reads in step (see derivedLegacySettings.ts): the group-chat umbrella on every level, and the
     * Träger's call permission where the page can write it.
     */
    const policiesAfter = useCallback(
        (changes: Record<string, PolicyValue<boolean>>, form: FormInstance) =>
            (field: string): PolicyValue<boolean> =>
                changes[field] ?? policyFor(field, form.getFieldValue(['settings', field])),
        [policyFor],
    );
    const umbrellaUpdate = useCallback(
        (changes: Record<string, PolicyValue<boolean>>, form: FormInstance) =>
            Object.keys(changes).some(isGroupChatMaster) && !(GROUP_CHAT_UMBRELLA in changes)
                ? groupChatUmbrellaUpdate(policiesAfter(changes, form), {
                      level: policyLevel,
                      restricted: restrictedFields.has(GROUP_CHAT_UMBRELLA),
                  })
                : null,
        [policiesAfter, policyLevel, restrictedFields],
    );
    // Called after the change was queued, so the call permission waits for that save.
    const followCalls = useCallback(
        (changes: Record<string, PolicyValue<boolean>>, form: FormInstance) => {
            const callField = Object.keys(changes).find(affectsCalls);
            if (!callsPermission || !callField) return;
            const policyOf = policiesAfter(changes, form);
            callsPermission.follow(
                callsAllowed((field) => policyOf(field).value),
                callField,
            );
        },
        [callsPermission, policiesAfter],
    );

    const changePolicy = useCallback(
        (fieldKey: string, next: PolicyValue<boolean>, form: FormInstance) => {
            const changes = { [fieldKey]: next };
            const umbrella = umbrellaUpdate(changes, form);
            applyPolicy(fieldKey, next, form);
            if (umbrella) applyPolicy(GROUP_CHAT_UMBRELLA, umbrella, form);
            followCalls(changes, form);
        },
        [applyPolicy, followCalls, umbrellaUpdate],
    );

    // Fields that belong together go out as one request where the page can save them so (#1560); the
    // umbrella they call for goes in the same request.
    const changePolicies = useCallback(
        (changes: Record<string, PolicyValue<boolean>>, form: FormInstance) => {
            if (!onPoliciesChange) {
                Object.entries(changes).forEach(([fieldKey, next]) => changePolicy(fieldKey, next, form));
                return;
            }
            const umbrella = umbrellaUpdate(changes, form);
            const all = umbrella ? { ...changes, [GROUP_CHAT_UMBRELLA]: umbrella } : changes;
            Object.entries(all).forEach(([fieldKey, next]) => {
                form.setFieldValue(['settings', fieldKey], next.value);
            });
            onPoliciesChange(all);
            followCalls(changes, form);
        },
        [changePolicy, followCalls, onPoliciesChange, umbrellaUpdate],
    );

    /**
     * Data stored before the tiles drove the two older switches can contradict them. Saying so where
     * it shows, with one explicit write to align it, never a silent write on load. The call permission
     * is only said where this page can write it (Träger); platform and Beratungsstelle pages cannot,
     * until ORISO-TenantService#380 retires the value.
     */
    const legacyNotices = (form: FormInstance, card: ChatTypeCardDef, getFieldValue: FormInstance['getFieldValue']) => {
        const master = card.masterField?.[1];
        if (!master) return null;
        const policyOf = (field: string) => policyFor(field, getFieldValue(['settings', field]));
        if (!policyOf(master).value) return null;
        const notices: ReactNode[] = [];
        if (isGroupChatMaster(master) && policyOf(GROUP_CHAT_UMBRELLA).value === false) {
            const umbrella = umbrellaUpdate({ [master]: policyOf(master) }, form);
            if (umbrella?.value) {
                notices.push(
                    <HintText
                        key="groupChat"
                        data-legacy-notice="groupChat"
                        title={t('tenants.permissions.legacyNotice.groupChat.title')}
                        actions={[
                            {
                                label: t('tenants.permissions.legacyNotice.groupChat.action'),
                                disabled: policyPending(GROUP_CHAT_UMBRELLA),
                                onClick: () => applyPolicy(GROUP_CHAT_UMBRELLA, umbrella, form),
                            },
                        ]}
                    >
                        {t('tenants.permissions.legacyNotice.groupChat.body')}
                    </HintText>,
                );
            }
        }
        if (callsPermission?.stored === false && tileOffersCalls(master, (field) => policyOf(field).value)) {
            notices.push(
                <HintText
                    key="calls"
                    data-legacy-notice="calls"
                    title={t('tenants.permissions.legacyNotice.calls.title')}
                    actions={[
                        {
                            label: t('tenants.permissions.legacyNotice.calls.action'),
                            disabled: callsPermission.pending,
                            onClick: () => callsPermission.follow(true),
                        },
                    ]}
                >
                    {t('tenants.permissions.legacyNotice.calls.body')}
                </HintText>,
            );
        }
        return notices.length ? <div role="status">{notices}</div> : null;
    };

    // One row for every switch on a tile: feature toggles and notification channels alike.
    const supportingTextFor = (row: {
        labelKey: string;
        policy: EffectivePolicy;
        note?: string;
        descriptionKey?: string;
    }) => {
        if (row.note) return row.note;
        const conflict = policyLevel === 'platform' ? null : conflictHintKey(row.policy);
        if (conflict) return t(`tenants.permissions.policy.source.${conflict}`);
        const descriptionKey = row.descriptionKey ?? featureDescriptionKey(row.labelKey);
        return descriptionKey ? t(descriptionKey) : undefined;
    };

    const toggleRow = (
        form: FormInstance,
        row: {
            setting: string;
            labelKey: string;
            policy: EffectivePolicy;
            disabled?: boolean;
            note?: string;
            descriptionKey?: string;
        },
    ) => (
        <PolicyOptionCard
            key={row.setting}
            Icon={OPTION_ICONS[row.labelKey]}
            featureKey={row.setting}
            label={t(row.labelKey)}
            level={policyLevel}
            policy={row.policy}
            pending={policyPending(row.setting)}
            disabled={row.disabled}
            supportingText={supportingTextFor(row)}
            onChange={(next) => changePolicy(row.setting, next, form)}
        />
    );

    const participantRow = (
        form: FormInstance,
        toggle: ChatTypeParticipantToggle,
        getFieldValue: FormInstance['getFieldValue'],
        audience: 'asker' | 'consultant' = 'asker',
    ) => {
        const isOn = (setting: string) => policyFor(setting, getFieldValue(['settings', setting])).value !== false;
        const accountEmailOff = Boolean(toggle.requiresAskerEmail) && !isOn('featureAskerEmailEnabled');
        const deliveryOff = toggle.worksWithDelivery && !isOn(toggle.worksWithDelivery);
        const nameEditingAllowed = channelsSetOnTraeger
            ? traegerChannelPolicies?.featureDisplayNameEditable?.value !== false
            : isOn('featureDisplayNameEditable');
        const accountNameEditingOff = toggle.requiresAskerNameEditing && !nameEditingAllowed;
        let note;
        if (toggle.notYetEffective) note = t('tenants.permissions.card.notifications.notYetEffective');
        else if (accountNameEditingOff) note = t('tenants.permissions.asker.displayName.masterOff');
        else if (accountEmailOff) note = t('tenants.permissions.asker.collection.masterOff');
        else if (deliveryOff) note = t('tenants.permissions.card.notifications.askNeedsDelivery');
        return toggleRow(form, {
            setting: toggle.setting,
            labelKey: toggle.labelKey,
            descriptionKey: participantDescriptionKey(audience, toggle.labelKey),
            policy: channelsSetOnTraeger
                ? traegerChannelPolicies?.[toggle.setting] ?? {
                      value: toggle.defaultValue ?? true,
                      mode: 'SUGGESTED',
                  }
                : policyFor(toggle.setting, getFieldValue(['settings', toggle.setting]) ?? toggle.defaultValue),
            disabled: channelsSetOnTraeger || toggle.notYetEffective || accountEmailOff || accountNameEditingOff,
            note,
        });
    };

    // Centre page: until the Träger's values are read, show a loader or say they are unavailable,
    // never defaults passed off as the Träger's.
    const participantSwitches = (
        form: FormInstance,
        card: ChatTypeCardDef,
        getFieldValue: FormInstance['getFieldValue'],
    ) => {
        if (channelsSetOnTraeger && traegerChannelPoliciesStatus === 'pending') {
            return (
                <div data-testid="traeger-channels-loading">
                    <Skeleton active title={false} paragraph={{ rows: 2 }} />
                </div>
            );
        }
        if (channelsSetOnTraeger && traegerChannelPoliciesStatus === 'error') {
            return (
                <p
                    className={styles.cardDescriptionSecondary}
                    role="status"
                    {...{ [TRAEGER_UNAVAILABLE_ATTRIBUTE]: '' }}
                >
                    {t('tenants.permissions.card.notifications.traegerUnavailable')}
                </p>
            );
        }
        const namePolicy = card.askerNamePolicy;
        return (
            <div className={styles.togglesList}>
                {namePolicy && participantRow(form, namePolicy, getFieldValue)}
                {card.notifications?.toggles.map((toggle) =>
                    participantRow(form, toggle, getFieldValue, card.notifications?.audience),
                )}
            </div>
        );
    };

    // Nothing implements an unavailable capability yet: it counts as locked off.
    const featurePolicy = (
        toggle: ChatTypeCardDef['toggles'][number],
        getFieldValue: FormInstance['getFieldValue'],
    ): EffectivePolicy =>
        unavailableCapabilityHintKey(toggle.requiresCapability)
            ? { value: false, mode: 'ENFORCED', inherited: true }
            : policyFor(toggle.field[1], getFieldValue(toggle.field));
    const offeredToggles = (card: ChatTypeCardDef, getFieldValue: FormInstance['getFieldValue']) =>
        card.toggles.filter((toggle) => !isHiddenByLockAbove(policyLevel, featurePolicy(toggle, getFieldValue)));

    const settingsFallback = initialValues.settings as Record<string, unknown> | undefined;

    // ORISO-Admin#1558: what a folded tile still says: on or off, how many extra features, the case sharing
    // and (Mail Beratung) whether supervision is on.
    const tileSummary = (
        card: ChatTypeCardDef,
        getFieldValue: FormInstance['getFieldValue'],
        masterEnabled: boolean,
    ) => {
        if (!masterEnabled) return t('tenants.permissions.card.summary.off');
        const available = offeredToggles(card, getFieldValue).filter(
            (toggle) => !unavailableCapabilityHintKey(toggle.requiresCapability),
        );
        const on = available.filter(
            (toggle) => policyFor(toggle.field[1], getFieldValue(toggle.field)).value !== false,
        ).length;
        const parts = [
            available.length > 0
                ? t('tenants.permissions.card.summary.on', { count: on, total: available.length })
                : t('tenants.permissions.card.summary.onPlain'),
        ];
        if (card.key === 'oneOnOne' && caseSharing?.policy) {
            parts.push(t(`tenants.permissions.caseSharing.summary.${caseSharing.policy.value}`));
        }
        if (card.key === 'oneOnOne') {
            const supervisionOn = policyFor(SUPERVISION_MASTER, getFieldValue(['settings', SUPERVISION_MASTER])).value;
            parts.push(t(supervisionSummaryKey(supervisionOn)));
            const teamSideChatOn = policyFor(TEAM_CHAT_MASTER, getFieldValue(['settings', TEAM_CHAT_MASTER])).value;
            parts.push(t(teamSideChatSummaryKey(teamSideChatOn), { name: t(TEAM_FUNCTIONS.chat.nameKey) }));
        }
        return parts.join(' · ');
    };

    const featureToggles = (
        form: FormInstance,
        card: ChatTypeCardDef,
        getFieldValue: FormInstance['getFieldValue'],
        masterEnabled: boolean,
    ) => (
        <>
            <div className={styles.togglesList}>
                {offeredToggles(card, getFieldValue).map((toggle) => {
                    const unavailableHintKey = unavailableCapabilityHintKey(toggle.requiresCapability);
                    const disabledByMaster = isSubToggleDisabled(card, toggle.field, masterEnabled);
                    const disabledHintKey =
                        unavailableHintKey || (disabledByMaster ? 'tenants.permissions.feature.requiresMaster' : null);
                    return toggleRow(form, {
                        setting: toggle.field[1],
                        labelKey: toggle.labelKey,
                        policy: featurePolicy(toggle, getFieldValue),
                        disabled: Boolean(unavailableHintKey) || disabledByMaster,
                        note: disabledHintKey
                            ? t(unavailableHintKey ? 'tenants.permissions.feature.notYetAvailable' : disabledHintKey)
                            : undefined,
                    });
                })}
            </div>
            {/* The reason is long: below the cards, so one card does not stretch the row. */}
            {[
                ...new Set(
                    offeredToggles(card, getFieldValue).flatMap((toggle) => [
                        unavailableCapabilityHintKey(toggle.requiresCapability),
                        toggle.appOnly ? APP_ONLY_HINT_KEY : null,
                    ]),
                ),
            ]
                .filter(Boolean)
                .map((hintKey) => (
                    <p key={hintKey} className={styles.cardDescriptionSecondary}>
                        {t(hintKey as string)}
                    </p>
                ))}
        </>
    );

    const masterRow = (form: FormInstance, card: ChatTypeCardDef, getFieldValue: FormInstance['getFieldValue']) => {
        const { masterField } = card;
        return (
            <div className={styles.masterRow}>
                {masterField ? (
                    <PermissionPolicyControl
                        featureKey={masterField[1]}
                        label={t('tenants.permissions.card.activated')}
                        level={policyLevel}
                        policy={policyFor(masterField[1], getFieldValue(masterField))}
                        pending={policyPending(masterField[1])}
                        onChange={(next) => changePolicy(masterField[1], next, form)}
                    />
                ) : (
                    <>
                        <span className={styles.masterLabel}>{t('tenants.permissions.card.activated')}</span>
                        <span className={styles.masterRowPlaceholder} aria-hidden>
                            —
                        </span>
                    </>
                )}
            </div>
        );
    };

    /**
     * One conversation-type tile. #1558: it folds up to a header with a short summary (as on the
     * Legal page), and each topic sits in a section of its own.
     */
    const renderTile = (
        form: FormInstance,
        card: ChatTypeCardDef,
        getFieldValue: FormInstance['getFieldValue'],
        masterEnabled: boolean,
    ) => {
        const CardIcon = card.Icon;
        const title = typeNames?.[card.key] ?? t(card.titleKey);
        const showLinks = card.key === 'liveChat' && Boolean(liveChatLinks);
        const help = CONVERSATION_HELP[card.key];
        return (
            <div
                className={styles.chatTypeTile}
                data-testid={`chat-type-card-${card.key}`}
                data-search-tile={card.titleKey}
            >
                <CollapsibleTile
                    icon={<CardIcon width={32} height={32} />}
                    title={title}
                    onIconClick={onEditTypeAppearance ? () => onEditTypeAppearance(card.key) : undefined}
                    iconLabel={t('tenants.permissions.card.editAppearance', { name: title })}
                    tourTarget={`permissions-${card.key}`}
                    status={tileSummary(card, getFieldValue, masterEnabled)}
                    defaultOpen
                >
                    <div className={styles.tileIntro}>
                        {masterRow(form, card, getFieldValue)}
                        {help && <TileHelpButton topic={help} tileTitle={title} tileIcon={<CardIcon />} />}
                    </div>
                    {legacyNotices(form, card, getFieldValue)}
                    <div className={showLinks ? styles.tileColumns : styles.tileSections}>
                        {(showLinks ||
                            (card.key === 'groupInternal' && recipientScope && policyLevel !== 'agency')) && (
                            <div className={styles.tileSections}>
                                {card.key === 'groupInternal' && recipientScope && policyLevel !== 'agency' && (
                                    <RecipientScopeControl
                                        {...recipientScope}
                                        asPanel
                                        level={policyLevel}
                                        disabled={!masterEnabled}
                                    />
                                )}
                                {showLinks && (
                                    <TileSections.Section
                                        wide
                                        id={`${card.key}-liveChatLinks`}
                                        title={t('liveChatLinks.title')}
                                    >
                                        {liveChatLinks}
                                    </TileSections.Section>
                                )}
                            </div>
                        )}
                        <div className={styles.tileSections}>
                            {renderJourneys && (
                                // ORISO-Frontend#2494 (Frank, 2026-11-24): the journeys start folded; the admin opens them.
                                <TileSections.Section
                                    wide
                                    id={`${card.key}-journeys`}
                                    title={t('journeys.title')}
                                    collapsible
                                    defaultOpen={false}
                                >
                                    {renderJourneys(card.key)}
                                </TileSections.Section>
                            )}

                            {offeredToggles(card, getFieldValue).length > 0 && (
                                <TileSections.Section
                                    wide
                                    id={`${card.key}-features`}
                                    title={t('tenants.permissions.card.configurableFeatures')}
                                    titleAction={<SectionHelp topic={CHAT_TYPE_HELP[card.key]} />}
                                    collapsible
                                >
                                    {featureToggles(form, card, getFieldValue, masterEnabled)}
                                </TileSections.Section>
                            )}

                            {card.key === 'oneOnOne' && caseSharing && (
                                <CaseSharingSection
                                    policy={caseSharing.policy}
                                    level={policyLevel}
                                    onChange={caseSharing.onChange}
                                    disabledReason={caseSharing.disabledReason}
                                    bothActive={caseSharing.bothActive}
                                    handoverSettings={
                                        <CaseHandoverCard
                                            embedded
                                            tenantId={caseHandoverTenantId}
                                            tenantPending={caseHandoverTenantPending}
                                            policyLevel={policyLevel}
                                            permissionPolicies={permissionPolicies}
                                            pendingPolicyFields={pendingPolicyFields}
                                        />
                                    }
                                />
                            )}

                            {/* ORISO-Admin#1561 (Frank, 2026-11-27): Supervision and Team-Sidechat side by side as
                                "Zusatzchats" of the Mail-Beratung tile on every level, after the case sharing. */}
                            {card.key === 'oneOnOne' && (
                                <SideChatsSection
                                    level={policyLevel}
                                    policyOf={(field) => policyFor(field, form.getFieldValue(['settings', field]))}
                                    pending={policyPending}
                                    onChange={(changes) => changePolicies(changes, form)}
                                />
                            )}

                            {/* ORISO-Admin#1242: a direct link opens a 1:1 session. */}
                            {card.key === 'oneOnOne' && (
                                <TileSections.Section
                                    wide
                                    id={`${card.key}-directInvite`}
                                    title={t('tenants.permissions.directInvite.title')}
                                    note={t('tenants.permissions.directInvite.description')}
                                    titleAction={<SectionHelp topic={directInviteHelp} />}
                                    collapsible
                                >
                                    <DirectInviteSection
                                        restrictedFields={restrictedFields}
                                        policyLevel={policyLevel}
                                        permissionPolicies={permissionPolicies}
                                        fallbackValues={settingsFallback}
                                        traegerPolicies={traegerDirectInvitePolicies}
                                        traegerPoliciesStatus={traegerChannelPoliciesStatus}
                                        pendingPolicyFields={pendingPolicyFields}
                                        onPolicyChange={(fieldKey, next) => changePolicy(fieldKey, next, form)}
                                    />
                                </TileSections.Section>
                            )}

                            {/* ORISO-UserService#1662: no Beratungsstelle value exists. */}
                            {card.key === 'oneOnOne' && policyLevel !== 'agency' && (
                                <TileSections.Section
                                    wide
                                    id={`${card.key}-guestAccounts`}
                                    title={t('tenants.permissions.guestAccountModes.title')}
                                    titleAction={<SectionHelp topic={GUEST_ACCOUNT_HELP} />}
                                    collapsible
                                    note={t('tenants.permissions.guestAccountModes.description')}
                                >
                                    <GuestAccountModeSection
                                        restrictedFields={restrictedFields}
                                        policyLevel={policyLevel}
                                        permissionPolicies={permissionPolicies}
                                        fallbackValues={settingsFallback}
                                        ownSettings={ownSettings}
                                        pendingPolicyFields={pendingPolicyFields}
                                        onPolicyChange={(fieldKey, next) => changePolicy(fieldKey, next, form)}
                                        onPoliciesChange={(changes) => changePolicies(changes, form)}
                                    />
                                </TileSections.Section>
                            )}

                            {card.key === 'oneOnOne' && (
                                <TileSections.Section
                                    wide
                                    id={`${card.key}-askerAccount`}
                                    title={t('tenants.permissions.asker.title')}
                                    titleAction={<SectionHelp topic={ASKER_HELP} />}
                                    collapsible
                                    note={t('tenants.permissions.asker.sectionDescription')}
                                >
                                    <AskerPermissionsCard
                                        embedded
                                        restrictedFields={restrictedFields}
                                        policyLevel={policyLevel}
                                        permissionPolicies={permissionPolicies}
                                        fallbackValues={settingsFallback}
                                        pendingPolicyFields={pendingPolicyFields}
                                        onPolicyChange={(fieldKey, next) => changePolicy(fieldKey, next, form)}
                                        channelToggles={hiddenTileChannelToggles}
                                    />
                                </TileSections.Section>
                            )}

                            {card.notifications && (
                                <TileSections.Section
                                    wide
                                    id={`${card.key}-participants`}
                                    titleAction={
                                        card.notifications.audience === 'asker' && (
                                            <SectionHelp topic={askerAccountHelp} />
                                        )
                                    }
                                    collapsible
                                    title={t(
                                        `tenants.permissions.card.notifications.${card.notifications.audience}Title`,
                                    )}
                                    note={
                                        channelsSetOnTraeger
                                            ? t('tenants.permissions.card.notifications.setOnTraeger')
                                            : undefined
                                    }
                                >
                                    {participantSwitches(form, card, getFieldValue)}
                                </TileSections.Section>
                            )}
                        </div>
                    </div>
                </CollapsibleTile>
            </div>
        );
    };

    return (
        <CardEditable
            key={`permissions-${tenantId}-${formStateKey}`}
            className={styles.transparentCardWrapper}
            isLoading={isLoading}
            initialValues={initialValues}
            titleKey="tenants.permissions.title"
            editMode
            hideSaveButton
            hideCancelButton
        >
            {({ form }) => (
                <div className={styles.cardGridOuter}>
                    <PermissionsIntro
                        cards={cardsToRender.map((card) => ({
                            key: card.key,
                            name: typeNames?.[card.key] ?? t(card.titleKey),
                            Icon: card.Icon,
                            tileKey: card.titleKey,
                        }))}
                    />
                    <CardGrid raster>
                        {/* ORISO-Admin#602: these two settings govern the account and the handover, so they
                            come before the per-chat-type feature cards. #1558: with the case-sharing
                            choice the handover lives on the Mailberatung tile instead. */}
                        {!caseSharing && (
                            <CardGrid.Item span={showsHandoverRules || askerInMailTile ? 3 : 1}>
                                <CaseHandoverCard
                                    tenantId={caseHandoverTenantId}
                                    tenantPending={caseHandoverTenantPending}
                                    policyLevel={policyLevel}
                                    permissionPolicies={permissionPolicies}
                                    pendingPolicyFields={pendingPolicyFields}
                                    onFeaturePolicyChange={(fieldKey, next) => changePolicy(fieldKey, next, form)}
                                />
                            </CardGrid.Item>
                        )}
                        {!askerInMailTile && (
                            <CardGrid.Item span={caseSharing || showsHandoverRules ? 3 : 2}>
                                <AskerPermissionsCard
                                    restrictedFields={restrictedFields}
                                    policyLevel={policyLevel}
                                    permissionPolicies={permissionPolicies}
                                    fallbackValues={settingsFallback}
                                    pendingPolicyFields={pendingPolicyFields}
                                    onPolicyChange={(fieldKey, next) => changePolicy(fieldKey, next, form)}
                                    channelToggles={hiddenTileChannelToggles}
                                />
                            </CardGrid.Item>
                        )}
                        {cardsToRender.map((card) => (
                            <CardGrid.Item key={card.key} span={TILE_SPAN[card.key]}>
                                <Form.Item
                                    noStyle
                                    shouldUpdate={(prev, curr) => {
                                        if (!card.masterField) return false;
                                        const [, masterKey] = card.masterField;
                                        // The Mail-Beratung summary also says whether the side chats are on.
                                        const keys =
                                            card.key === 'oneOnOne'
                                                ? [masterKey, SUPERVISION_MASTER, TEAM_CHAT_MASTER]
                                                : [masterKey];
                                        return keys.some((key) => prev?.settings?.[key] !== curr?.settings?.[key]);
                                    }}
                                >
                                    {({ getFieldValue }) => {
                                        const { masterField } = card;
                                        const masterEnabled = masterField
                                            ? policyFor(masterField[1], getFieldValue(masterField)).value
                                            : true;
                                        return renderTile(form, card, getFieldValue, masterEnabled);
                                    }}
                                </Form.Item>
                            </CardGrid.Item>
                        ))}
                        {calendar && policyLevel !== 'agency' && (
                            <CardGrid.Item span={2}>
                                <CalendarCard {...calendar} level={policyLevel} />
                            </CardGrid.Item>
                        )}
                    </CardGrid>
                </div>
            )}
        </CardEditable>
    );
};
