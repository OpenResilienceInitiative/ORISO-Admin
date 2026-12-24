/**
 * Inactivity sign-out and "stay signed in", set by the platform admin per user type
 * (ORISO-Frontend#1071 decision D4, ORISO-Admin#1623). The values live in the TenantService
 * (ORISO-TenantService#400), which validates the same ranges.
 */
export const SESSION_USER_TYPES = ['asker', 'consultant'] as const;
export type SessionUserType = (typeof SESSION_USER_TYPES)[number];

export interface SessionPolicy {
    /** Minutes without keyboard, pointer or touch input before the app signs the person out. */
    inactivityMinutes: number;
    /** Whether the sign-in page offers "stay signed in" to this user type. */
    staySignedInEnabled: boolean;
    /** Longest time a person of this user type may stay signed in, in days. */
    staySignedInMaxDays: number;
}

export const SESSION_POLICY_SETTINGS = ['inactivityMinutes', 'staySignedInEnabled', 'staySignedInMaxDays'] as const;
export type SessionPolicySetting = (typeof SESSION_POLICY_SETTINGS)[number];

export interface SessionPolicySettings extends Record<SessionUserType, SessionPolicy> {
    /** Sent back on save, so a concurrent change ends in a 409 instead of being overwritten. */
    revision: number;
}

/** One line of the audit log: one setting of one user type got a new value. */
export interface SessionPolicyChange {
    userType: SessionUserType;
    setting: SessionPolicySetting;
    /** Null for the first recorded value. */
    oldValue: string | null;
    newValue: string;
    /** Null when the system recorded the value (introduction default). */
    changedByName: string | null;
    /** ISO date-time from which the new value applies. */
    effectiveFrom: string;
}

/** 15 minutes is the smallest value the TenantService accepts and the KDG default (ADR-049 D7). */
export const SESSION_INACTIVITY_STEP_MINUTES = 15;
/** Ten hours: the longest session the Keycloak realm allows today (`ssoSessionMaxLifespan`). */
export const SESSION_INACTIVITY_MAX_MINUTES = 600;
export const SESSION_POLICY_DEFAULT: SessionPolicy = {
    inactivityMinutes: 30,
    staySignedInEnabled: false,
    staySignedInMaxDays: 30,
};
/** Up to six months for advice seekers, 30 days for counsellors. */
export const STAY_SIGNED_IN_MAX_DAYS: Record<SessionUserType, number> = { asker: 180, consultant: 30 };
