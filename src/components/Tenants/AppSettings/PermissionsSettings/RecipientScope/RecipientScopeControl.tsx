import { useEffect, useRef, useState, type ReactNode } from 'react';
import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import LockIcon from '@mui/icons-material/Lock';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import StoreOutlinedIcon from '@mui/icons-material/StoreOutlined';
import { useTranslation } from 'react-i18next';
import { M3FabMenu, type M3FabMenuItem } from '../../../../M3FabMenu';
import { Notify } from '../../../../Notify';
import { ReactComponent as LockOpenRightFilledIcon } from '../../../../../resources/img/svg/oriso/lock_open_right_filled_20px.svg';
import controlStyles from '../../../../PermissionPolicyControl/styles.module.scss';
import cardStyles from '../PolicyOptionCard/styles.module.scss';
import type { PermissionPolicyMode, RecipientScope, RecipientScopePolicy } from '../../../../../types/permissionPolicy';
import { RECIPIENT_SCOPES, isRecipientScopeLocked, resolveRecipientScopePolicy } from './recipientScopePolicy';
import styles from './styles.module.scss';

const RECIPIENT_SCOPE_KEY = 'tenants.permissions.card.groupInternal.recipientScope';

/** One glyph per reach, narrowest first: the centre, its Träger, the whole platform. */
const SCOPE_ICON: Record<RecipientScope, ReactNode> = {
    AGENCY: <StoreOutlinedIcon aria-hidden data-icon="scope-agency" />,
    TENANT: <AccountTreeOutlinedIcon aria-hidden data-icon="scope-tenant" />,
    PLATFORM: <PublicOutlinedIcon aria-hidden data-icon="scope-platform" />,
};

const modeIcon = (mode: PermissionPolicyMode) =>
    mode === 'ENFORCED' ? <LockIcon /> : <LockOpenRightFilledIcon aria-hidden data-icon="lock-open-right-filled" />;

export type RecipientScopeControlProps = {
    /**
     * The setting as the API served it. Absent on a backend without the field (TenantService#321 not
     * deployed): the control then shows the default read-only, because a save would be ignored.
     */
    policy?: Partial<RecipientScopePolicy> | null;
    level: 'platform' | 'tenant';
    /** Internal group chats are switched off on this tile: the setting stays visible, but cannot change. */
    disabled?: boolean;
    /** Rejects when the save fails; the control then says so and shows the served value again. */
    onSave: (next: Pick<RecipientScopePolicy, 'value' | 'mode'>) => Promise<unknown>;
    /**
     * Translation prefix of the texts. The same three scopes (centre, Träger, platform) also set how
     * far counsellors see colleagues' calendars (ADR-032), with their own wording.
     */
    i18nKey?: string;
    testId?: string;
    /** Drawn as a white panel, like the other sections of a conversation-type tile (#1558). */
    asPanel?: boolean;
    /** `data-feature-policy` of the row, so tours and tests tell the group-chat scope and the calendar reach apart. */
    featureKey?: string;
};

/**
 * "Who can be picked" for internal group chats (ORISO-Admin#1215), and the calendar reach (ADR-032):
 * one of three scopes. Drawn like every other Funktionszugriff setting: a card with the status and
 * its lock, and the shared policy menu. The platform admin picks scope × Adjustable/Requirement in
 * one step; a Träger admin picks the scope (nothing below the Träger stores it, so it stays
 * adjustable unless the Träger already stored a requirement) and sees a platform requirement
 * read-only. A pick is saved at once, as everywhere on the page; picking the entry already in force
 * saves nothing, so an inherited value keeps following the platform.
 */
export const RecipientScopeControl = ({
    policy,
    level,
    disabled = false,
    onSave,
    i18nKey: KEY = RECIPIENT_SCOPE_KEY,
    testId = 'recipient-scope-control',
    asPanel = false,
    featureKey = 'recipientScope',
}: RecipientScopeControlProps) => {
    const { t } = useTranslation();
    const available = policy != null;
    const resolved = resolveRecipientScopePolicy(policy);
    const locked = !available || isRecipientScopeLocked(resolved, level);
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    /** The entry being saved, shown until the server answers. */
    const [picked, setPicked] = useState<{ value: RecipientScope; mode: PermissionPolicyMode } | null>(null);
    const rootRef = useRef<HTMLElement>(null);
    const refocus = useRef(false);

    // The menu closes without returning focus and its button is disabled while the save runs: give the
    // focus back to it, so a keyboard user continues where they were.
    useEffect(() => {
        if (saving || !refocus.current) return;
        refocus.current = false;
        const active = document.activeElement;
        if (active && active !== document.body && rootRef.current?.contains(active)) return;
        if (active && active !== document.body && !(active instanceof HTMLButtonElement && active.disabled)) return;
        rootRef.current?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')?.focus();
    }, [saving]);

    const title = t(`${KEY}.title`);
    const choiceLabel = (value: RecipientScope, mode: PermissionPolicyMode) =>
        t(`tenants.permissions.policy.choiceWithMode.${mode}`, { choice: t(`${KEY}.option.${value}.label`) });

    const option = (value: RecipientScope, mode: PermissionPolicyMode): M3FabMenuItem => ({
        key: `${value}-${mode}`,
        label: choiceLabel(value, mode),
        description: t(`${KEY}.option.${value}.description`),
        icon: modeIcon(mode),
    });
    // Only the platform sets a requirement; below the Träger nothing stores the scope. A requirement a
    // Träger already stored itself is kept, not silently turned into a recommendation.
    const tenantMode: PermissionPolicyMode = resolved.inherited ? 'SUGGESTED' : resolved.mode;
    const modes: PermissionPolicyMode[] = level === 'platform' ? ['ENFORCED', 'SUGGESTED'] : [tenantMode];
    const items = modes.flatMap((mode) => RECIPIENT_SCOPES.map((value) => option(value, mode)));

    const select = async (key: string) => {
        setOpen(false);
        const [value, mode] = key.split('-') as [RecipientScope, PermissionPolicyMode];
        if (value === resolved.value && mode === resolved.mode) return;
        setPicked({ value, mode });
        setSaving(true);
        setFailed(false);
        refocus.current = true;
        try {
            await onSave({ value, mode });
        } catch {
            setFailed(true);
        } finally {
            setPicked(null);
            setSaving(false);
        }
    };

    const marker = (() => {
        if (!available) return null;
        if (level === 'platform') return resolved.inherited ? t(`${KEY}.marker.default`) : null;
        return resolved.inherited ? t(`${KEY}.marker.inherited`) : t(`${KEY}.marker.own`);
    })();

    let note: string | null = null;
    if (!available) note = t(`${KEY}.unavailable`);
    else if (disabled) note = t('tenants.permissions.feature.requiresMaster');
    else if (locked) note = t(`${KEY}.lockedNote`);
    else if (level === 'tenant' && resolved.inherited && resolved.mode === 'SUGGESTED') {
        note = t(`${KEY}.recommendedNote`);
    }

    const shown = picked ?? resolved;
    const current = choiceLabel(shown.value, shown.mode);
    const openLabel = t(
        level === 'platform' ? 'tenants.permissions.policy.openMenu' : 'tenants.permissions.policy.openChoices',
    );
    return (
        <section
            ref={rootRef}
            className={asPanel ? `${styles.control} ${styles.panel}` : styles.control}
            data-testid={testId}
            aria-label={title}
        >
            <div className={cardStyles.card} data-feature-policy={featureKey}>
                <div className={controlStyles.control}>
                    <div className={controlStyles.copy}>
                        <span className={controlStyles.label}>{title}</span>
                        <span className={controlStyles.meta}>
                            {modeIcon(shown.mode)}
                            {t(
                                shown.mode === 'ENFORCED'
                                    ? 'tenants.permissions.policy.enforced'
                                    : 'tenants.permissions.policy.suggestion',
                            )}
                        </span>
                        <span className={controlStyles.supportingText}>
                            {t(`${KEY}.option.${shown.value}.description`)}
                        </span>
                        {marker && <span className={controlStyles.supportingText}>{marker}</span>}
                    </div>
                    {locked ? (
                        <button
                            type="button"
                            className={`${controlStyles.readOnlyButton} ${controlStyles.active}`}
                            aria-label={`${title}: ${current}`}
                            disabled
                        >
                            {SCOPE_ICON[resolved.value]}
                        </button>
                    ) : (
                        <M3FabMenu
                            variant="action"
                            tone="primary"
                            triggerIcon={SCOPE_ICON[shown.value]}
                            items={items}
                            activeKey={`${shown.value}-${shown.mode}`}
                            open={open}
                            disabled={disabled || saving}
                            onOpenChange={setOpen}
                            onSelect={select}
                            openLabel={`${title}: ${openLabel} – ${current}`}
                            closeLabel={t('tenants.permissions.policy.closeMenu')}
                        />
                    )}
                </div>
            </div>

            <p className={styles.note}>{t(`${KEY}.intro`)}</p>
            {note && (
                <p className={styles.note}>
                    {locked && available && !disabled && <LockIcon aria-hidden className={styles.noteIcon} />}
                    {note}
                </p>
            )}

            {failed && (
                <Notify title={t('notify.title.permissions')} severity="error">
                    {t('tenants.permissions.policy.saveError')}
                </Notify>
            )}
        </section>
    );
};
