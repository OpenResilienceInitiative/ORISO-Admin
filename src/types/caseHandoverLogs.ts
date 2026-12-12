export interface CaseHandoverLogEntry {
    requestId: number;
    sessionId: number;
    /** Träger and Beratungsstelle of the case (ORISO-Admin#1368); names are null when unknown. */
    tenantId?: number | null;
    tenantName?: string | null;
    agencyId?: number | null;
    agencyName?: string | null;
    status: string;
    auditOutcome?: string | null;
    reasonCode: string;
    reasonLabel: string;
    explanation: string;
    clientConsentRequired: boolean;
    policyAuthority?: string | null;
    createdAt: string;
    resolvedAt?: string | null;
    requesterConsultantId: string;
    /** @deprecated A login, never shown (ORISO-Admin#1368). Use `requesterName`. */
    requesterUsername?: string | null;
    requesterName?: string | null;
    previousConsultantId?: string | null;
    /** @deprecated A login, never shown (ORISO-Admin#1368). Use `previousName`. */
    previousUsername?: string | null;
    previousName?: string | null;
}

export interface CaseHandoverLogsResponse {
    data: CaseHandoverLogEntry[];
    total: number;
    page: number;
    perPage: number;
}
