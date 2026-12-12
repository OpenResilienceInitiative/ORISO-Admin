/**
 * The configuration log (ADR-049, ORISO-Admin#1368): who changed which global setting, when, from what to what.
 * Contract: `GET ${userServiceURL}/service/useradmin/configuration-changes` (ORISO-UserService#1941). Every
 * admin role may read it; only the platform admin changes the settings, so `changedBy.role` is
 * `PLATFORM_ADMIN` today.
 */
export interface ConfigurationChangeEntry {
    id: number;
    /** ISO instant. */
    changedAt: string | null;
    /** A dotted key such as `deletion.chatType.MAIL.readWindow`. */
    settingKey: string;
    /** `DELETION` today; more groups follow. */
    settingGroup: string | null;
    /** A display name only, never a login; null when the name is not known. */
    changedBy: { displayName: string | null; role: string | null } | null;
    /** ISO-8601 durations: whole days as `P14D` (48 hours → `P2D`), otherwise `PT36H` or `PT30M`. */
    oldValue: string | null;
    newValue: string | null;
    /** Whom the change affects: staff at once, or advice seekers only for what starts after it. */
    appliesTo: string | null;
    /** Set when one click on a profile caused the change. */
    preset: string | null;
}

export interface ConfigurationChangesResponse {
    data: ConfigurationChangeEntry[];
    total: number;
    /** 1-based. */
    page: number;
    perPage: number;
}
