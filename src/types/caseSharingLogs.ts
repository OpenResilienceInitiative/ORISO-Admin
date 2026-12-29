/** The case sharing model a Beratungsstelle starts new cases under (ORISO-Frontend#2494). */
export type CaseSharingModel = 'CASE_HANDOVER' | 'TEAM_COUNSELLING' | 'NONE';

/**
 * Where the switch was made: the agency settings, or by changing the type of the Beratungsstelle. PARENT_POLICY
 * is a rule of the Träger or platform that the Beratungsstelle followed; the system writes that entry when it
 * notices the change (ORISO-UserService#2056).
 */
export type CaseSharingChangeSource = 'AGENCY_SETTINGS' | 'AGENCY_TYPE' | 'AGENCY_CREATED' | 'PARENT_POLICY';

export type CaseSharingActorKind = 'PERSON' | 'SYSTEM' | 'UNKNOWN';

/** One switch of a Beratungsstelle's case sharing model. It applies to new cases only. */
export interface CaseSharingChangeEntry {
    id: number;
    agencyId: number;
    agencyName?: string | null;
    tenantId?: number | null;
    /** Träger name from the TenantService; null in single-tenant mode or when unknown (ORISO-Admin#1368). */
    tenantName?: string | null;
    /** Whole-second UTC instant, e.g. "2026-11-25T09:30:00Z". */
    changedAt: string;
    /** Display name of the person who saved the change, never a login; null when unknown (ORISO-Admin#1368). */
    changedBy?: string | null;
    /** PERSON = an admin, SYSTEM = a technical account or job, UNKNOWN = older entry without actor data. */
    changedByKind?: CaseSharingActorKind | string | null;
    /** null for the first recorded model of a Beratungsstelle. */
    previousModel?: CaseSharingModel | string | null;
    newModel: CaseSharingModel | string;
    source: CaseSharingChangeSource | string;
}

/** `GET /service/agencyadmin/agencies/case-sharing-changes`, newest first. */
export interface CaseSharingChangesResponse {
    total: number;
    entries: CaseSharingChangeEntry[];
}
