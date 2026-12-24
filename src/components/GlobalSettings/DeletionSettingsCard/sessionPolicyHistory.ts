import type { SessionPolicyChange } from '../../../types/SessionPolicySettings';

/** One value of one setting with the time it applied: from `effectiveFrom` until the next change. */
export interface SessionPolicyPeriod extends SessionPolicyChange {
    /** Null while the value still applies. */
    effectiveUntil: string | null;
}

const time = (dateTime: string) => new Date(dateTime).getTime();

/**
 * Turns the audit log (one line per change) into periods: a value applied from its own
 * `effectiveFrom` until the next change of the same setting for the same user type. Newest first.
 */
export const toSessionPolicyPeriods = (changes: SessionPolicyChange[]): SessionPolicyPeriod[] => {
    const oldestFirst = [...changes].sort((a, b) => time(a.effectiveFrom) - time(b.effectiveFrom));
    const nextChangeAt = new Map<string, string>();
    const periods: SessionPolicyPeriod[] = [];
    for (let index = oldestFirst.length - 1; index >= 0; index -= 1) {
        const change = oldestFirst[index];
        const key = `${change.userType}:${change.setting}`;
        periods.push({ ...change, effectiveUntil: nextChangeAt.get(key) ?? null });
        nextChangeAt.set(key, change.effectiveFrom);
    }
    return periods;
};
