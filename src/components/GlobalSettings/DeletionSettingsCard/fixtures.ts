import { DELETION_SETTING_KEYS, type DeletionPreset, type DeletionSetting } from '../../../types/DeletionSettings';
import { DELETION_PRESET_VALUES, type DeletionCardData } from './deletionSettingsModel';

/** Stored, logged, but no deletion job reads it yet: today only the Mail read window works (ORISO-Admin#1367). */
const IN_EFFECT = new Set<string>(['deletion.chatType.MAIL.readWindow']);
const STAFF = new Set<string>(['deletion.chatType.INTERNAL_GROUP_CHAT.retention']);
/** Read windows: one minute to 30 days (ADR-049 D2). */
const READ_WINDOW_LIMITS = { min: 'PT1M', max: 'P30D' };
const LIMITS = new Map([
    ['deletion.chatType.MAIL.readWindow', READ_WINDOW_LIMITS],
    ['deletion.chatType.GROUP_CHAT.readWindow', READ_WINDOW_LIMITS],
]);

/**
 * A complete answer of all four stores, every value on the given preset. For tests and stories.
 * The default date is midday UTC, so it reads as 11 December from UTC−11 to UTC+11.
 */
export const deletionFixture = (preset: DeletionPreset, validSince: string | null = '2026-12-11T12:00:00Z') => {
    const values = DELETION_PRESET_VALUES[preset];
    const settings: DeletionSetting[] = DELETION_SETTING_KEYS.map((key) => ({
        key,
        value: values.deletion[key],
        defaultValue: DELETION_PRESET_VALUES.DSGVO_DEFAULTS.deletion[key],
        // Mail retention shows the "default" label while it is on its default; a changed value has a date.
        validSince:
            key === 'deletion.chatType.MAIL.retention' &&
            values.deletion[key] === DELETION_PRESET_VALUES.DSGVO_DEFAULTS.deletion[key]
                ? null
                : validSince,
        appliesTo: STAFF.has(key) ? 'STAFF_IMMEDIATELY' : 'NEW_ADVICE_SEEKERS',
        inEffect: IN_EFFECT.has(key),
        min: LIMITS.get(key)?.min ?? 'PT1M',
        max: LIMITS.get(key)?.max ?? 'P730D',
    }));
    const data: DeletionCardData = {
        deletion: { settings },
        accountInactivity: { ...values.accountInactivity, revision: 3 },
        temporaryAccounts: {
            ...values.temporaryAccounts,
            hidePasswordField: false,
            messageRetention: 'GUEST_DECIDES',
            revision: 5,
        },
        sessionPolicy: {
            asker: { ...values.sessionPolicy.asker },
            consultant: { ...values.sessionPolicy.consultant },
            admin: { ...values.sessionPolicy.admin },
            revision: 7,
        },
    };
    return data;
};
