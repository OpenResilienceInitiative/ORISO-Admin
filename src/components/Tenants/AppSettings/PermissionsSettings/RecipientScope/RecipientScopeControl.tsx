import { useState, type ReactNode } from 'react';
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
};

/**
 * "Who can be picked" for internal group chats (ORISO-Admin#1215), and the calendar reach (ADR-032):
 * one of three scopes. Drawn like every other Funktionszugriff setting: a card with the status and
 * its lock, and the shared policy menu. The platform admin picks scope × Adjustable/Requirement in
 * one step; a Träger admin picks the scope (stored as adjustable, nothing below the Träger stores
 * it) and sees a platform requirement read-only. A pick is saved at once, as everywhere on the page.
 */
export const RecipientScopeControl = ({
    policy,
    level,
    disabled = false,
    onSave,
    i18nKey: KEY = RECIPIENT_SCOPE_KEY,
    testId = 'recipient-scope-control',
    asPanel = false,
}: RecipientScopeControlProps) => {
    const { t } = useTranslation();
    const available = policy != null;
    const resolved = resolveRecipientScopePolicy(policy);
    const locked = !available || isRecipientScopeLocked(resolved, level);
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);

    const title = t(`${KEY}.title`);
    const choiceLabel = (value: RecipientScope, mode: PermissionPolicyMode) =>
        t(`tenants.permissions.policy.choiceWithMode.${mode}`, { choice: t(`${KEY}.option.${value}.label`) });

    const option = (value: RecipientScope, mode: PermissionPolicyMode): M3FabMenuItem => ({
        key: `${value}-${mode}`,
        label: choiceLabel(value, mode),
        description: t(`${KEY}.option.${value}.description`),
        icon: modeIcon(mode),
    });
    // Only the platform sets a requirement; below the Träger nothing stores the scope.
    const modes: PermissionPolicyMode[] = level === 'platform' ? ['ENFORCED', 'SUGGESTED'] : ['SUGGESTED'];
    const items = modes.flatMap((mode) => RECIPIENT_SCOPES.map((value) => option(value, mode)));

    const select = async (key: string) => {
        setOpen(false);
        const [value, mode] = key.split('-') as [RecipientScope, PermissionPolicyMode];
        if (value === resolved.value && mode === resolved.mode && !resolved.inherited) return;
        setSaving(true);
        setFailed(false);
        try {
            await onSave({ value, mode });
        } catch {
            setFailed(true);
        } finally {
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

    const current = choiceLabel(resolved.value, resolved.mode);
    return (
        <section
            className={asPanel ? `${styles.control} ${styles.panel}` : styles.control}
            data-testid={testId}
            aria-label={title}
        >
            <div className={cardStyles.card} data-feature-policy="recipientScope">
                <div className={controlStyles.control}>
                    <div className={controlStyles.copy}>
                        <span className={controlStyles.label}>{title}</span>
                        <span className={controlStyles.meta}>
                            {modeIcon(resolved.mode)}
                            {t(
                                resolved.mode === 'ENFORCED'
                                    ? 'tenants.permissions.policy.enforced'
                                    : 'tenants.permissions.policy.suggestion',
                            )}
                        </span>
                        <span className={controlStyles.supportingText}>
                            {t(`${KEY}.option.${resolved.value}.description`)}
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
                            triggerIcon={SCOPE_ICON[resolved.value]}
                            items={items}
                            activeKey={`${resolved.value}-${resolved.mode}`}
                            open={open}
                            disabled={disabled || saving}
                            onOpenChange={setOpen}
                            onSelect={select}
                            openLabel={`${title}: ${t('tenants.permissions.policy.openMenu')} – ${current}`}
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
