export type SupervisorLogAction = 'ADDED' | 'REMOVED' | 'REPLACED';

export interface SupervisorLogEntry {
    relationId: number;
    sessionId: number;
    /** Träger and Beratungsstelle of the case (ORISO-Admin#1368); names are null when unknown. */
    tenantId?: number | null;
    tenantName?: string | null;
    agencyId?: number | null;
    agencyName?: string | null;
    action: SupervisorLogAction | string;
    eventDate: string; // ISO date-time
    supervisorConsultantId: string;
    /** @deprecated A login, never shown (ORISO-Admin#1368). Use the matching `*Name`. */
    supervisorUsername?: string | null;
    supervisorName?: string | null;
    /** REPLACED only (#2494 *6): the supervisor who was replaced. */
    previousSupervisorConsultantId?: string | null;
    /** @deprecated A login, never shown (ORISO-Admin#1368). Use the matching `*Name`. */
    previousSupervisorUsername?: string | null;
    previousSupervisorName?: string | null;
    /** Who made the change: added, removed or replaced. Null for removals recorded before #2494. */
    actorConsultantId?: string | null;
    /** @deprecated A login, never shown (ORISO-Admin#1368). Use the matching `*Name`. */
    actorUsername?: string | null;
    actorName?: string | null;
    /** The justification the counsellor typed. */
    notes?: string | null;
    reasonCode?: string | null;
}

export interface SupervisorLogsResponse {
    data: SupervisorLogEntry[];
    total: number;
    page: number;
    perPage: number;
}
