/**
 * Labels and colours for the case-handover audit log (A-W9).
 *
 * The values mirror what ORISO-UserService writes: `CaseHandoverRequest.Status` and the
 * `OUTCOME_*` constants in `CaseHandoverService`. A value missing here still renders (raw,
 * grey), so a new backend value is visible instead of hidden; add it here and to the locales.
 */

export type CaseHandoverTagColor = 'green' | 'gold' | 'red' | 'blue' | 'default';

const STATUS_COLORS = {
    PENDING: 'gold',
    PENDING_RECIPIENT_ACCEPTANCE: 'gold',
    PENDING_CLIENT_CONSENT: 'gold',
    GRANTED_PENDING_CLIENT_OPTOUT: 'blue',
    GRANTED: 'green',
    RECIPIENT_DECLINED: 'red',
    DENIED: 'red',
    CLIENT_CONSENT_DECLINED: 'red',
    EXPIRED: 'default',
    RECLAIMED: 'blue',
    WITHDRAWN: 'default',
} as const satisfies Record<string, CaseHandoverTagColor>;

const AUDIT_OUTCOME_COLORS = {
    ACTIVE_OWNER: 'green',
    ACCESS_GRANTED: 'green',
    ACCESS_GRANTED_PENDING_CLIENT_OPTOUT: 'blue',
    CLIENT_OPTOUT_CONFIRMED: 'green',
    TEAM_READER: 'blue',
    PENDING_CLIENT_CONSENT: 'gold',
    PENDING_RECIPIENT_ACCEPTANCE: 'gold',
    ACCESS_DENIED: 'red',
    RECIPIENT_DECLINED: 'red',
    CLIENT_CONSENT_DECLINED: 'red',
    CLIENT_OPTOUT_DECLINED_AFTER_TAKEOVER: 'red',
    OFFER_WITHDRAWN: 'default',
    ACCESS_EXPIRED: 'default',
    ALREADY_ANSWERED: 'default',
    NOT_REQUESTED: 'default',
    RECLAIMED: 'blue',
} as const satisfies Record<string, CaseHandoverTagColor>;

export const CASE_HANDOVER_STATUSES = Object.keys(STATUS_COLORS);
export const CASE_HANDOVER_AUDIT_OUTCOMES = Object.keys(AUDIT_OUTCOME_COLORS);

// Values that ended without effect (expired, withdrawn, already answered) are neutral grey.
const resolveColor = (colors: Record<string, CaseHandoverTagColor>, value: string | null | undefined) =>
    (value && colors[value]) || 'default';

export const statusColor = (status: string | null | undefined): CaseHandoverTagColor =>
    resolveColor(STATUS_COLORS, status);

export const auditOutcomeColor = (outcome: string | null | undefined): CaseHandoverTagColor =>
    resolveColor(AUDIT_OUTCOME_COLORS, outcome);

export const statusTranslationKey = (status: string) => `caseHandoverLogs.status.${status}`;

export const auditOutcomeTranslationKey = (outcome: string) => `caseHandoverLogs.auditOutcome.${outcome}`;
