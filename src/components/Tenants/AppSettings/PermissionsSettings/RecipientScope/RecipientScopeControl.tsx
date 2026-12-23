import { useEffect, useRef, useState } from 'react';
import LockIcon from '@mui/icons-material/Lock';
import { useTranslation } from 'react-i18next';
import { Notify } from '../../../../Notify';
import { PillGroup } from '../../../../PillGroup';
import { PolicyModeLock } from '../../../../PermissionPolicyControl/PermissionPolicyControl';
import controlStyles from '../../../../PermissionPolicyControl/styles.module.scss';
import cardStyles from '../PolicyOptionCard/styles.module.scss';
import type { PermissionPolicyMode, RecipientScope, RecipientScopePolicy } from '../../../../../types/permissionPolicy';
import { RECIPIENT_SCOPES, isRecipientScopeLocked, resolveRecipientScopePolicy } from './recipientScopePolicy';
import styles from './styles.module.scss';

const RECIPIENT_SCOPE_KEY = 'tenants.permissions.card.groupInternal.recipientScope';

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
 * "Who can be picked" for internal group chats (ORISO-Admin#1215), and the calendar reach (ADR-032).
 * Same logic as every other Funktionszugriff setting (#1756, Frank 9 Dec): the lock is the
 * requirement and switches only Vorgabe ↔ Anpassbar (`PolicyModeLock`, the lock of
 * `PermissionPolicyControl`); how far the choice reaches is a row of pills (`PillGroup`). On/off of
 * the feature itself stays with the tile's own round button. A Träger picks the scope only (nothing
 * below it stores the scope) and sees a platform requirement read-only. Every change is saved at
 * once; picking the scope already in force saves nothing, so an inherited value keeps following.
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
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    /** The change being saved, shown until the server answers. */
    const [pending, setPending] = useState<{ value: RecipientScope; mode: PermissionPolicyMode } | null>(null);
    const rootRef = useRef<HTMLElement>(null);
    /** The pill or lock the admin used; disabled while the save runs, it gets the focus back after. */
    const usedButton = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        if (saving || !usedButton.current) return;
        const button = usedButton.current;
        usedButton.current = null;
        const active = document.activeElement;
        if (active && active !== document.body && !(active instanceof HTMLButtonElement && active.disabled)) return;
        if (button.isConnected && !button.disabled) button.focus();
    }, [saving]);

    const save = async (next: { value: RecipientScope; mode: PermissionPolicyMode }) => {
        if (next.value === resolved.value && next.mode === resolved.mode) return;
        const active = document.activeElement;
        usedButton.current = active instanceof HTMLButtonElement && rootRef.current?.contains(active) ? active : null;
        setPending(next);
        setSaving(true);
        setFailed(false);
        try {
            await onSave(next);
        } catch {
            setFailed(true);
        } finally {
            setPending(null);
            setSaving(false);
        }
    };

    const shown = pending ?? resolved;
    // A Träger keeps the mode it has (a requirement it stored itself stays one); an inherited value
    // becomes its own adjustable choice.
    const modeForScope: PermissionPolicyMode =
        level === 'platform' || !resolved.inherited ? resolved.mode : 'SUGGESTED';
    const title = t(`${KEY}.title`);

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

    return (
        <section
            ref={rootRef}
            className={asPanel ? `${styles.control} ${styles.panel}` : styles.control}
            data-testid={testId}
            aria-label={title}
        >
            <div className={cardStyles.card} data-feature-policy={featureKey}>
                <div className={styles.scope}>
                    <div className={controlStyles.copy}>
                        <span className={controlStyles.label}>{title}</span>
                        <PolicyModeLock
                            label={title}
                            mode={shown.mode}
                            // Only the platform sets a requirement for the Träger below it.
                            canSetRule={level === 'platform' && available && !disabled}
                            pending={saving}
                            onToggle={(mode) => save({ value: resolved.value, mode })}
                        />
                        <span className={controlStyles.supportingText}>
                            {t(`${KEY}.option.${shown.value}.description`)}
                        </span>
                        {marker && <span className={controlStyles.supportingText}>{marker}</span>}
                    </div>
                    <fieldset className={styles.pills} aria-label={t(`${KEY}.groupLabel`)}>
                        <PillGroup
                            mode="single"
                            options={RECIPIENT_SCOPES.map((value) => ({
                                value,
                                label: t(`${KEY}.option.${value}.label`),
                            }))}
                            value={[shown.value]}
                            disabled={locked || disabled || saving}
                            onChange={(next) => save({ value: next[0] as RecipientScope, mode: modeForScope })}
                        />
                    </fieldset>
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
