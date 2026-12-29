/**
 * Deletion settings of the platform (ADR-049 D7, ORISO-Admin#1367). Contract:
 * `GET/PUT ${userServiceURL}/service/useradmin/deletion-settings`. Every admin role may read them;
 * only the platform admin may change them (ADR-049 D4).
 */
export const DELETION_SETTING_KEYS = [
    'deletion.chatType.MAIL.readWindow',
    'deletion.chatType.MAIL.retention',
    'deletion.chatType.LIVE_CHAT.endAfter',
    'deletion.chatType.LIVE_CHAT.retention',
    'deletion.chatType.GROUP_CHAT.readWindow',
    'deletion.chatType.GROUP_CHAT.retention',
    'deletion.chatType.INTERNAL_GROUP_CHAT.retention',
    'deletion.adviceSeekerAccount.readWindow',
    'deletion.deletedAdviceSeekerNotice',
    'deletion.caseHandover.retention',
] as const;
export type DeletionSettingKey = (typeof DELETION_SETTING_KEYS)[number];

/** ADR-049 D2: a staff setting applies at once; an advice-seeker setting only to what starts after saving. */
export const DELETION_APPLIES_TO = ['STAFF_IMMEDIATELY', 'NEW_ADVICE_SEEKERS'] as const;
export type DeletionAppliesTo = (typeof DELETION_APPLIES_TO)[number];

export interface DeletionSetting {
    key: DeletionSettingKey;
    /**
     * ISO-8601 duration in days, hours, minutes or seconds (java.time.Duration), e.g. `P14D` or `PT30S`;
     * `PT0S` means immediately, `OFF` means nothing is deleted automatically.
     */
    value: string;
    defaultValue: string;
    /** Null while the default applies. */
    validSince: string | null;
    appliesTo: DeletionAppliesTo;
    /** False: the value is stored and logged, but no deletion job uses it yet. */
    inEffect: boolean;
    /** Smallest and largest allowed value, ISO-8601 durations. */
    min: string;
    max: string;
    /** Whether `OFF` is allowed; missing from a UserService that does not know it yet. */
    offAllowed?: boolean;
}

/**
 * What happens to the self-help circles of a counsellor whose account is deleted
 * (ORISO-Frontend#2974). The one value of the card that is a choice and not a period.
 */
export const STAFF_CIRCLES_KEY = 'deletion.staffAccount.circles';
export const STAFF_CIRCLE_RULES = ['TAKEOVER_REQUIRED', 'TAKEOVER_PROPOSED', 'ALWAYS_DELETE'] as const;
export type StaffCircleRule = (typeof STAFF_CIRCLE_RULES)[number];

export interface StaffCirclesSetting
    extends Omit<DeletionSetting, 'key' | 'value' | 'defaultValue' | 'min' | 'max' | 'offAllowed'> {
    key: typeof STAFF_CIRCLES_KEY;
    value: StaffCircleRule;
    defaultValue: StaffCircleRule;
    allowedValues?: StaffCircleRule[];
}

export interface DeletionSettings {
    settings: (DeletionSetting | StaffCirclesSetting)[];
}

export const DELETION_PRESETS = ['KDG_DEFAULTS', 'DSGVO_DEFAULTS'] as const;
export type DeletionPreset = (typeof DELETION_PRESETS)[number];

export interface DeletionSettingsUpdate {
    /**
     * `expectedValue` is the value the card showed. The UserService refuses the whole save with 409
     * when the stored value is no longer the same, so a second admin cannot overwrite it unseen.
     */
    changes: { key: DeletionSettingKey | typeof STAFF_CIRCLES_KEY; value: string; expectedValue: string }[];
    /** The preset the platform admin clicked; null for a change of single values. */
    preset: DeletionPreset | null;
}
