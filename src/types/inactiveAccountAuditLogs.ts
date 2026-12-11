export type InactiveAccountRole = 'ASKER' | 'CONSULTANT' | 'ADMIN';

/** One inactivity notification (Security-06), as `GET /service/users/inactive-accounts/audit-logs` sends it. */
export interface InactiveAccountAuditLogEntry {
    id: number;
    accountRole: InactiveAccountRole | string;
    accountId: string;
    /** Shown name of the inactive account; null for advice seekers (ORISO-Admin#1368). */
    accountName?: string | null;
    accountTenantId?: number | null;
    accountTenantName?: string | null;
    lastActivityAt?: string | null;
    thresholdDays: number;
    recipientAdminId?: string | null;
    /** Shown name of the admin who was told; the e-mail address is never shown. */
    recipientAdminName?: string | null;
    /** @deprecated Platform admins only, never shown (ORISO-Admin#1368). */
    recipientEmail?: string | null;
    emailDispatched?: boolean | null;
    createDate: string;
}

export interface InactiveAccountAuditLogsResponse {
    data: InactiveAccountAuditLogEntry[];
    total: number;
    page: number;
    perPage: number;
}
