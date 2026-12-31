import type { AccountInactivitySettings } from '../../../types/AccountInactivitySettings';
import {
    DELETION_SETTING_KEYS,
    STAFF_CIRCLE_RULES,
    STAFF_CIRCLES_KEY,
    type DeletionAppliesTo,
    type DeletionPreset,
    type DeletionSetting,
    type DeletionSettingKey,
    type DeletionSettings,
    type DeletionSettingsUpdate,
    type StaffCircleRule,
    type StaffCirclesSetting,
} from '../../../types/DeletionSettings';
import type { SessionPolicy, SessionPolicySettings } from '../../../types/SessionPolicySettings';
import type { TemporaryAccountSettings } from '../../../types/TemporaryAccountSettings';

/* ------------------------------------------------------------------ periods */

const SECONDS = { seconds: 1, minutes: 60, hours: 3600, days: 86_400 } as const;
type TimeUnit = keyof typeof SECONDS;
/** What the unit field offers: a unit for the amount next to it, or a choice that needs no amount. */
export const DURATION_UNITS = ['immediately', 'seconds', 'minutes', 'hours', 'days', 'off'] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

/** ADR-049 D7: a period in seconds (0 = immediately), or `OFF` for "never delete automatically". */
export type DeletionPeriod = number | 'OFF';

const ISO_DURATION = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/;

/**
 * The seconds of an ISO-8601 duration in days, hours, minutes and seconds, the shapes
 * java.time.Duration writes. Undefined for anything else, e.g. `P12M`.
 */
const isoToSeconds = (iso: string | null | undefined): number | undefined => {
    if (!iso) return undefined;
    const match = ISO_DURATION.exec(iso);
    if (!match || iso === 'P' || iso.endsWith('T')) return undefined;
    const [, days = '0', hours = '0', minutes = '0', seconds = '0'] = match;
    return (
        Number(days) * SECONDS.days +
        Number(hours) * SECONDS.hours +
        Number(minutes) * SECONDS.minutes +
        Number(seconds)
    );
};

/** The period a stored value stands for: `OFF` or an ISO-8601 duration. */
export const isoToPeriod = (iso: string | null | undefined): DeletionPeriod | undefined =>
    iso === 'OFF' ? 'OFF' : isoToSeconds(iso);

/** The amount and unit a period field shows: the largest unit that divides the value. */
export type PeriodParts = { amount: number; unit: TimeUnit } | { amount?: undefined; unit: 'immediately' | 'off' };

export const splitPeriod = (period: DeletionPeriod): PeriodParts => {
    if (period === 'OFF') return { unit: 'off' };
    if (period === 0) return { unit: 'immediately' };
    const unit = (['days', 'hours', 'minutes'] as const).find((candidate) => period % SECONDS[candidate] === 0);
    return { amount: period / SECONDS[unit ?? 'seconds'], unit: unit ?? 'seconds' };
};

/** `P14D`, `PT36H`, `PT90M` or `PT30S`: the largest unit that divides the value; `PT0S` or `OFF` without one. */
export const periodToIso = (period: DeletionPeriod): string => {
    const parts = splitPeriod(period);
    if (parts.unit === 'off') return 'OFF';
    if (parts.unit === 'immediately') return 'PT0S';
    if (parts.unit === 'days') return `P${parts.amount}D`;
    return `PT${parts.amount}${parts.unit.charAt(0).toUpperCase()}`;
};

/** The unit a form field holds, or minutes when it holds none. */
export const durationUnitOf = (value: string | number | boolean | undefined): DurationUnit =>
    DURATION_UNITS.find((unit) => unit === value) ?? 'minutes';

export const hasAmount = (unit: DurationUnit): unit is TimeUnit => unit !== 'immediately' && unit !== 'off';

export const toPeriod = (amount: number, unit: DurationUnit): DeletionPeriod => {
    if (unit === 'off') return 'OFF';
    return hasAmount(unit) ? amount * SECONDS[unit] : 0;
};

/** The range the UserService sent for a value, in seconds. */
export const rangeOf = (setting: DeletionSetting) => ({
    min: isoToSeconds(setting.min) ?? 0,
    max: isoToSeconds(setting.max) ?? Number.MAX_SAFE_INTEGER,
});

export const isAllowed = (setting: DeletionSetting, period: DeletionPeriod) => {
    if (period === 'OFF') return setting.offAllowed === true;
    const { min, max } = rangeOf(setting);
    return period >= min && period <= max;
};

/* ------------------------------------------------------------------ data */

/** ADR-049 D5: a third sign-in group. The TenantService may not send it yet; the card shows it only when it does. */
export const SESSION_GROUPS = ['asker', 'consultant', 'admin'] as const;
export type SessionGroup = (typeof SESSION_GROUPS)[number];
export type SessionPolicyWithAdmin = SessionPolicySettings & { admin?: SessionPolicy };

/** "Stay signed in" at most: six months for advice seekers, 30 days for counsellors and admins (D5). */
export const STAY_SIGNED_IN_LIMIT_DAYS: Record<SessionGroup, number> = { asker: 180, consultant: 30, admin: 30 };
/** Idle sign-out in steps of 15 minutes, so the KDG defaults (15 minutes) can be set; at most ten hours. */
export const SIGN_OUT_STEP_MINUTES = 15;
export const SIGN_OUT_MAX_MINUTES = 600;

export type AccountInactivityValues = Pick<
    AccountInactivitySettings,
    'askerMonths' | 'consultantMonths' | 'otherMonths'
>;
export type TemporaryAccountValues = Pick<
    TemporaryAccountSettings,
    'callDeleteAfterMinutes' | 'callMaxLifetimeHours' | 'chatInactivityDays'
>;
export const ACCOUNT_INACTIVITY_FIELDS = ['askerMonths', 'consultantMonths', 'otherMonths'] as const;
export const TEMPORARY_ACCOUNT_FIELDS = [
    'callDeleteAfterMinutes',
    'callMaxLifetimeHours',
    'chatInactivityDays',
] as const;

/** What the card shows: each store as loaded; a store that could not be loaded is undefined. */
export interface DeletionCardData {
    deletion?: DeletionSettings;
    accountInactivity?: AccountInactivitySettings;
    temporaryAccounts?: TemporaryAccountSettings;
    sessionPolicy?: SessionPolicyWithAdmin;
}

/** The values of every store in one shape; periods of the deletion settings as DeletionPeriod. */
export interface DeletionCardValues {
    accountInactivity?: AccountInactivityValues;
    temporaryAccounts?: TemporaryAccountValues;
    deletion?: Partial<Record<DeletionSettingKey, DeletionPeriod>>;
    /** Missing while the UserService does not know the setting. No profile holds a value for it. */
    staffCircles?: StaffCircleRule;
    sessionPolicy?: Partial<Record<SessionGroup, SessionPolicy>>;
}

/* ------------------------------------------------------------------ presets */

interface DeletionPresetValues {
    accountInactivity: AccountInactivityValues;
    temporaryAccounts: TemporaryAccountValues;
    deletion: Record<DeletionSettingKey, string>;
    sessionPolicy: Record<SessionGroup, SessionPolicy>;
}

/**
 * ADR-049 D7: the two profiles, one click each. DSGVO column → GDPR defaults, KDG column → KDG
 * defaults. Durations as java.time.Duration writes them (12 months = 365 days). The values are
 * proposals awaiting legal review. A forgotten live chat ends after the same time in both, because no
 * rule sets it. The case handover period is the same in both: the ADR sets 12 months, above the
 * six-month minimum the DSFA names (UserService#1115). The read window after an account deletion is
 * the same too: only its default, 48 hours, is decided (ORISO-Frontend#2974). Where "stay signed
 * in" is off, the maximum is not part of the profile and keeps its stored value.
 */
export const DELETION_PRESET_VALUES: Record<DeletionPreset, DeletionPresetValues> = {
    KDG_DEFAULTS: {
        accountInactivity: { askerMonths: 6, consultantMonths: 6, otherMonths: 6 },
        temporaryAccounts: { callDeleteAfterMinutes: 5, callMaxLifetimeHours: 12, chatInactivityDays: 14 },
        deletion: {
            'deletion.chatType.MAIL.readWindow': 'P7D',
            'deletion.chatType.MAIL.retention': 'P180D',
            'deletion.chatType.LIVE_CHAT.endAfter': 'PT6H',
            'deletion.chatType.LIVE_CHAT.retention': 'PT24H',
            'deletion.chatType.GROUP_CHAT.readWindow': 'P7D',
            'deletion.chatType.GROUP_CHAT.retention': 'P14D',
            'deletion.chatType.INTERNAL_GROUP_CHAT.retention': 'P30D',
            'deletion.adviceSeekerAccount.readWindow': 'PT48H',
            'deletion.deletedAdviceSeekerNotice': 'P14D',
            'deletion.caseHandover.retention': 'P365D',
        },
        sessionPolicy: {
            asker: { inactivityMinutes: 15, staySignedInEnabled: true, staySignedInMaxDays: 7 },
            consultant: { inactivityMinutes: 15, staySignedInEnabled: false, staySignedInMaxDays: 30 },
            admin: { inactivityMinutes: 15, staySignedInEnabled: false, staySignedInMaxDays: 30 },
        },
    },
    DSGVO_DEFAULTS: {
        accountInactivity: { askerMonths: 12, consultantMonths: 12, otherMonths: 12 },
        temporaryAccounts: { callDeleteAfterMinutes: 15, callMaxLifetimeHours: 24, chatInactivityDays: 30 },
        deletion: {
            'deletion.chatType.MAIL.readWindow': 'P14D',
            'deletion.chatType.MAIL.retention': 'P365D',
            'deletion.chatType.LIVE_CHAT.endAfter': 'PT6H',
            'deletion.chatType.LIVE_CHAT.retention': 'PT48H',
            'deletion.chatType.GROUP_CHAT.readWindow': 'P14D',
            'deletion.chatType.GROUP_CHAT.retention': 'P30D',
            'deletion.chatType.INTERNAL_GROUP_CHAT.retention': 'P90D',
            'deletion.adviceSeekerAccount.readWindow': 'PT48H',
            'deletion.deletedAdviceSeekerNotice': 'P30D',
            'deletion.caseHandover.retention': 'P365D',
        },
        sessionPolicy: {
            asker: { inactivityMinutes: 30, staySignedInEnabled: true, staySignedInMaxDays: 30 },
            consultant: { inactivityMinutes: 30, staySignedInEnabled: true, staySignedInMaxDays: 30 },
            admin: { inactivityMinutes: 30, staySignedInEnabled: false, staySignedInMaxDays: 30 },
        },
    },
};

const isDeletionKey = (key: string): key is DeletionSettingKey => DELETION_SETTING_KEYS.some((known) => known === key);

export const deletionSettingOf = (data: DeletionSettings | undefined, key: DeletionSettingKey) =>
    data?.settings.find((setting): setting is DeletionSetting => setting.key === key);

export const staffCirclesSettingOf = (data: DeletionSettings | undefined) =>
    data?.settings.find((setting): setting is StaffCirclesSetting => setting.key === STAFF_CIRCLES_KEY);

/** The rule a stored or selected value stands for; undefined for one this Admin does not know. */
export const staffCircleRuleOf = (value?: string | number | boolean): StaffCircleRule | undefined =>
    STAFF_CIRCLE_RULES.find((rule) => rule === value);

export const sessionGroupsOf = (policy: SessionPolicyWithAdmin | undefined): SessionGroup[] =>
    policy ? SESSION_GROUPS.filter((group) => policy[group] !== undefined) : [];

/** The loaded data in the shape of the presets. */
export const valuesOf = (data: DeletionCardData): DeletionCardValues => {
    const deletion: Partial<Record<DeletionSettingKey, DeletionPeriod>> = {};
    data.deletion?.settings.forEach((setting) => {
        const period = isoToPeriod(setting.value);
        if (isDeletionKey(setting.key) && period !== undefined) deletion[setting.key] = period;
    });
    const policy = data.sessionPolicy;
    return {
        accountInactivity: data.accountInactivity && {
            askerMonths: data.accountInactivity.askerMonths,
            consultantMonths: data.accountInactivity.consultantMonths,
            otherMonths: data.accountInactivity.otherMonths,
        },
        temporaryAccounts: data.temporaryAccounts && {
            callDeleteAfterMinutes: data.temporaryAccounts.callDeleteAfterMinutes,
            callMaxLifetimeHours: data.temporaryAccounts.callMaxLifetimeHours,
            chatInactivityDays: data.temporaryAccounts.chatInactivityDays,
        },
        deletion: data.deletion ? deletion : undefined,
        staffCircles: staffCircleRuleOf(staffCirclesSettingOf(data.deletion)?.value),
        sessionPolicy: policy && Object.fromEntries(sessionGroupsOf(policy).map((group) => [group, policy[group]])),
    };
};

const samePolicy = (current: SessionPolicy, target: SessionPolicy) =>
    current.inactivityMinutes === target.inactivityMinutes &&
    current.staySignedInEnabled === target.staySignedInEnabled &&
    // The maximum only counts while "stay signed in" is on.
    (!target.staySignedInEnabled || current.staySignedInMaxDays === target.staySignedInMaxDays);

/** Whether every loaded value equals the preset. Stores that are not loaded do not count. */
export const matchesPreset = (values: DeletionCardValues, preset: DeletionPreset) => {
    const target = DELETION_PRESET_VALUES[preset];
    const { accountInactivity, temporaryAccounts, deletion, sessionPolicy } = values;
    if (
        accountInactivity &&
        ACCOUNT_INACTIVITY_FIELDS.some((f) => accountInactivity[f] !== target.accountInactivity[f])
    )
        return false;
    if (temporaryAccounts && TEMPORARY_ACCOUNT_FIELDS.some((f) => temporaryAccounts[f] !== target.temporaryAccounts[f]))
        return false;
    if (
        deletion &&
        DELETION_SETTING_KEYS.some(
            (key) => deletion[key] !== undefined && deletion[key] !== isoToPeriod(target.deletion[key]),
        )
    )
        return false;
    if (sessionPolicy) {
        return SESSION_GROUPS.every((group) => {
            const current = sessionPolicy[group];
            return !current || samePolicy(current, target.sessionPolicy[group]);
        });
    }
    return true;
};

/** Which profile the values follow; `CUSTOM` once one value differs from both. Undefined while nothing is loaded. */
export type DeletionProfile = DeletionPreset | 'CUSTOM';
export const detectProfile = (values: DeletionCardValues): DeletionProfile | undefined => {
    const loaded = Boolean(
        values.accountInactivity || values.temporaryAccounts || values.deletion || values.sessionPolicy,
    );
    if (!loaded) return undefined;
    if (matchesPreset(values, 'KDG_DEFAULTS')) return 'KDG_DEFAULTS';
    if (matchesPreset(values, 'DSGVO_DEFAULTS')) return 'DSGVO_DEFAULTS';
    return 'CUSTOM';
};

/** The preset's values for the stores that are loaded; the "stay signed in" maximum stays where the preset turns it off. */
export const presetTarget = (values: DeletionCardValues, preset: DeletionPreset): DeletionCardValues => {
    const target = DELETION_PRESET_VALUES[preset];
    const { deletion, sessionPolicy } = values;
    return {
        accountInactivity: values.accountInactivity && { ...target.accountInactivity },
        temporaryAccounts: values.temporaryAccounts && { ...target.temporaryAccounts },
        deletion:
            deletion &&
            Object.fromEntries(
                DELETION_SETTING_KEYS.filter((key) => deletion[key] !== undefined).map((key) => [
                    key,
                    isoToPeriod(target.deletion[key]),
                ]),
            ),
        // Whether a circle outlives its owner is no retention period: a preset leaves the choice alone.
        staffCircles: values.staffCircles,
        sessionPolicy:
            sessionPolicy &&
            Object.fromEntries(
                SESSION_GROUPS.flatMap((group) => {
                    const current = sessionPolicy[group];
                    if (!current) return [];
                    const next = target.sessionPolicy[group];
                    return [
                        [
                            group,
                            next.staySignedInEnabled
                                ? { ...next }
                                : { ...next, staySignedInMaxDays: current.staySignedInMaxDays },
                        ],
                    ];
                }),
            ),
    };
};

/**
 * The first deletion value of `target` that the range the UserService sent for it does not allow.
 * A preset is checked against it before any store is written, as a manual edit is.
 */
export const firstOutOfRange = (data: DeletionCardData, target: DeletionCardValues): DeletionSetting | undefined =>
    data.deletion?.settings.find((setting): setting is DeletionSetting => {
        if (setting.key === STAFF_CIRCLES_KEY) return false;
        const period = target.deletion?.[setting.key];
        return period !== undefined && !isAllowed(setting, period);
    });

/* ------------------------------------------------------------------ save plan */

/** One request per store whose values change, in the order they are sent. */
export interface DeletionSavePlan {
    accountInactivity?: AccountInactivitySettings;
    temporaryAccounts?: TemporaryAccountSettings;
    sessionPolicy?: SessionPolicyWithAdmin;
    deletion?: DeletionSettingsUpdate;
    /**
     * The deletion settings `deletion` was planned from. The save reads them again first and stops
     * early when another admin changed them; the UserService also refuses each change whose
     * `expectedValue` is no longer stored, which closes the gap between that read and the PUT.
     */
    deletionBase?: DeletionSettings;
}

/** Whether two answers of the deletion store hold the same values (durations compared by length). */
export const sameDeletionValues = (a: DeletionSettings, b: DeletionSettings) => {
    const left = valuesOf({ deletion: a });
    const right = valuesOf({ deletion: b });
    return (
        left.staffCircles === right.staffCircles &&
        DELETION_SETTING_KEYS.every((key) => left.deletion?.[key] === right.deletion?.[key])
    );
};

/**
 * The requests that bring `base` to `target`. A store without a change gets no request. The
 * deletion request carries `preset` only when at least one deletion value changes: the UserService
 * refuses an empty list of changes, so a preset that changes only the older stores is not logged
 * as a preset.
 */
export const planSave = (
    base: DeletionCardData,
    target: DeletionCardValues,
    preset: DeletionPreset | null,
): DeletionSavePlan => {
    const current = valuesOf(base);
    const plan: DeletionSavePlan = {};

    const nextInactivity = target.accountInactivity;
    if (
        base.accountInactivity &&
        nextInactivity &&
        ACCOUNT_INACTIVITY_FIELDS.some((f) => current.accountInactivity?.[f] !== nextInactivity[f])
    ) {
        plan.accountInactivity = { ...base.accountInactivity, ...nextInactivity };
    }

    const nextTemporary = target.temporaryAccounts;
    if (
        base.temporaryAccounts &&
        nextTemporary &&
        TEMPORARY_ACCOUNT_FIELDS.some((f) => current.temporaryAccounts?.[f] !== nextTemporary[f])
    ) {
        plan.temporaryAccounts = { ...base.temporaryAccounts, ...nextTemporary };
    }

    const nextPolicy = target.sessionPolicy;
    if (base.sessionPolicy && nextPolicy) {
        const groups = sessionGroupsOf(base.sessionPolicy);
        const changed = groups.some((group) => {
            const before = base.sessionPolicy?.[group];
            const after = nextPolicy[group];
            return (
                before &&
                after &&
                (before.inactivityMinutes !== after.inactivityMinutes ||
                    before.staySignedInEnabled !== after.staySignedInEnabled ||
                    before.staySignedInMaxDays !== after.staySignedInMaxDays)
            );
        });
        if (changed) {
            plan.sessionPolicy = {
                ...base.sessionPolicy,
                ...Object.fromEntries(groups.map((group) => [group, nextPolicy[group] ?? base.sessionPolicy?.[group]])),
            };
        }
    }

    if (base.deletion && target.deletion) {
        const nextDeletion = target.deletion;
        const changes: DeletionSettingsUpdate['changes'] = DELETION_SETTING_KEYS.flatMap((key) => {
            const after = nextDeletion[key];
            const before = current.deletion?.[key];
            return after !== undefined && before !== undefined && before !== after
                ? [{ key, value: periodToIso(after), expectedValue: periodToIso(before) }]
                : [];
        });
        if (current.staffCircles && target.staffCircles && current.staffCircles !== target.staffCircles) {
            changes.push({
                key: STAFF_CIRCLES_KEY,
                value: target.staffCircles,
                expectedValue: current.staffCircles,
            });
        }
        // The UserService refuses an empty list of changes; the preset is logged with the values it sets.
        if (changes.length > 0) {
            plan.deletion = { changes, preset };
            plan.deletionBase = base.deletion;
        }
    }
    return plan;
};

export const isEmptyPlan = (plan: DeletionSavePlan) =>
    !plan.accountInactivity && !plan.temporaryAccounts && !plan.sessionPolicy && !plan.deletion;

/** The periods a save sets to "immediately". A value that already was is no change, so it is not in the plan. */
export const newlyImmediate = (plan: DeletionSavePlan): DeletionSettingKey[] =>
    (plan.deletion?.changes ?? []).flatMap(({ key, value }) =>
        isDeletionKey(key) && isoToPeriod(value) === 0 ? [key] : [],
    );

/* ------------------------------------------------------------------ labels and links */

/**
 * The key that names a value on the card. Only the deletion keys are in the configuration log; the
 * older stores get a key of the same shape, without a link.
 */
export const configurationLogKey = {
    accountInactivity: (field: (typeof ACCOUNT_INACTIVITY_FIELDS)[number]) => `accountInactivity.${field}`,
    temporaryAccounts: (field: (typeof TEMPORARY_ACCOUNT_FIELDS)[number]) => `temporaryAccounts.${field}`,
    sessionPolicy: (group: SessionGroup) => `sessionPolicy.${group}`,
    deletion: (key: DeletionSettingKey) => key,
};

/** ADR-049 D2 for the values of the older stores, which do not report it themselves. */
export const APPLIES_TO = {
    accountInactivity: {
        askerMonths: 'NEW_ADVICE_SEEKERS',
        // The UserService fixes the period when it creates the account, for staff too.
        consultantMonths: 'NEW_ACCOUNTS',
        otherMonths: 'NEW_ACCOUNTS',
    },
    temporaryAccounts: 'NEW_ADVICE_SEEKERS',
} as const satisfies {
    accountInactivity: Record<(typeof ACCOUNT_INACTIVITY_FIELDS)[number], DeletionAppliesTo | 'NEW_ACCOUNTS'>;
    temporaryAccounts: DeletionAppliesTo;
};

export type { DeletionSetting };
