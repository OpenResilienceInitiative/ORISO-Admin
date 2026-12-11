import type { LogFilters } from './logFilters';

interface Placed {
    tenantId?: number | null;
    tenantName?: string | null;
    agencyId?: number | null;
    agencyName?: string | null;
}

/** Names for the Träger and Beratungsstelle filters from the loaded entries, for a filter set by a link. */
export const placeLabels = (entries: Placed[], filters: LogFilters) => ({
    tenantLabel: entries.find((entry) => entry.tenantId === filters.tenantId && entry.tenantName)?.tenantName ?? null,
    agencyLabel: entries.find((entry) => entry.agencyId === filters.agencyId && entry.agencyName)?.agencyName ?? null,
});
