import {
    DELETION_SETTING_KEYS,
    STAFF_CIRCLE_RULES,
    STAFF_CIRCLES_KEY,
    type DeletionPreset,
    type DeletionSettings,
} from '../../../types/DeletionSettings';
import { DELETION_PRESET_VALUES, type DeletionCardData } from './deletionSettingsModel';

/** The values a deletion job reads today; the others are stored and logged only (ORISO-Admin#1367). */
const IN_EFFECT = new Set<string>([
    'deletion.chatType.MAIL.readWindow',
    'deletion.chatType.LIVE_CHAT.endAfter',
    'deletion.chatType.LIVE_CHAT.retention',
    'deletion.chatType.GROUP_CHAT.readWindow',
    'deletion.adviceSeekerAccount.readWindow',
    'deletion.caseHandover.retention',
]);
const STAFF = new Set<string>([
    'deletion.chatType.INTERNAL_GROUP_CHAT.retention',
    'deletion.deletedAdviceSeekerNotice',
    'deletion.caseHandover.retention',
]);
/** Read windows: at most 30 days and never off (ADR-049 D1). */
const READ_WINDOW_LIMITS = { min: 'PT0S', max: 'P30D', offAllowed: false };
const LIMITS = new Map([
    ['deletion.chatType.MAIL.readWindow', READ_WINDOW_LIMITS],
    ['deletion.chatType.GROUP_CHAT.readWindow', READ_WINDOW_LIMITS],
    ['deletion.chatType.LIVE_CHAT.endAfter', { min: 'PT1H', max: 'P1D', offAllowed: false }],
    // Guests are told that their chat is deleted after 48 hours (ORISO-Admin#1366).
    ['deletion.chatType.LIVE_CHAT.retention', { min: 'PT0S', max: 'P2D', offAllowed: false }],
    ['deletion.adviceSeekerAccount.readWindow', READ_WINDOW_LIMITS],
]);

/**
 * A complete answer of all four stores, every value on the given preset. For tests and stories.
 * The default date is midday UTC, so it reads as 11 December from UTC−11 to UTC+11.
 */
export const deletionFixture = (preset: DeletionPreset, validSince: string | null = '2026-12-11T12:00:00Z') => {
    const values = DELETION_PRESET_VALUES[preset];
    const settings: DeletionSettings['settings'] = DELETION_SETTING_KEYS.map((key) => ({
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
        min: LIMITS.get(key)?.min ?? 'PT0S',
        max: LIMITS.get(key)?.max ?? 'P3650D',
        offAllowed: LIMITS.get(key)?.offAllowed ?? true,
    }));
    settings.push({
        key: STAFF_CIRCLES_KEY,
        value: 'TAKEOVER_PROPOSED',
        defaultValue: 'TAKEOVER_PROPOSED',
        validSince,
        appliesTo: 'STAFF_IMMEDIATELY',
        inEffect: true,
        allowedValues: [...STAFF_CIRCLE_RULES],
    });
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
