import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Notify } from '../../../../Notify';
import type { PolicyValue } from '../../../../../types/permissionPolicy';
import { PolicyOptionCard } from '../PolicyOptionCard';
import { isCalendarPolicyLocked, resolveShowAskerUsernamesPolicy } from './calendarPolicy';
import styles from '../RecipientScope/styles.module.scss';

const KEY = 'tenants.permissions.calendar.showAskerUsernames';

export type AskerUsernamesControlProps = {
    /** The setting as the API served it. Absent on a backend without the field: shown read-only. */
    policy?: Partial<PolicyValue<boolean>> | null;
    level: 'platform' | 'tenant';
    /** Rejects when the save fails; the control then says so and shows the served value again. */
    onSave: (next: Pick<PolicyValue<boolean>, 'value' | 'mode'>) => Promise<unknown>;
};

/**
 * "Show advice seekers' usernames" in colleagues' calendars (ADR-032): off by default, and never
 * more than the username. The same card as every other switch on Funktionszugriff: the round button
 * switches it, the lock makes it a requirement (platform only), and a change is saved at once.
 */
export const AskerUsernamesControl = ({ policy, level, onSave }: AskerUsernamesControlProps) => {
    const { t } = useTranslation();
    const available = policy != null;
    const resolved = resolveShowAskerUsernamesPolicy(policy);
    const locked = !available || isCalendarPolicyLocked(resolved, level);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const rootRef = useRef<HTMLElement>(null);
    /** The button the admin used; it is disabled while the save runs and gets the focus back after. */
    const usedButton = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        if (saving || !usedButton.current) return;
        const button = usedButton.current;
        usedButton.current = null;
        const active = document.activeElement;
        if (active && active !== document.body && !(active instanceof HTMLButtonElement && active.disabled)) return;
        if (button.isConnected && !button.disabled) button.focus();
    }, [saving]);

    const change = async (next: PolicyValue<boolean>) => {
        const active = document.activeElement;
        usedButton.current = active instanceof HTMLButtonElement && rootRef.current?.contains(active) ? active : null;
        setSaving(true);
        setFailed(false);
        // A Träger switches the value only; a requirement it stored itself is kept (nothing below stores it).
        const mode = level === 'platform' || resolved.inherited ? next.mode : resolved.mode;
        try {
            await onSave({ value: next.value, mode });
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
    else if (locked) note = t(`${KEY}.lockedNote`);
    else if (level === 'tenant' && resolved.inherited && resolved.mode === 'SUGGESTED') {
        note = t(`${KEY}.recommendedNote`);
    }

    return (
        <section
            ref={rootRef}
            className={styles.control}
            data-testid="calendar-asker-usernames-control"
            aria-label={t(`${KEY}.title`)}
        >
            <PolicyOptionCard
                featureKey="calendarShowAskerUsernames"
                label={t(`${KEY}.title`)}
                policy={resolved}
                // Nothing below the Träger stores the calendar: like a centre's switch, the Träger
                // switches it and sees the lock, but does not set a requirement of its own.
                level={level === 'platform' ? 'platform' : 'agency'}
                pending={saving}
                disabled={!available}
                supportingText={t(`${KEY}.intro`)}
                onChange={change}
            />
            {marker && <p className={styles.note}>{marker}</p>}
            {note && <p className={styles.note}>{note}</p>}
            {failed && (
                <Notify title={t('notify.title.permissions')} severity="error">
                    {t('tenants.permissions.policy.saveError')}
                </Notify>
            )}
        </section>
    );
};
