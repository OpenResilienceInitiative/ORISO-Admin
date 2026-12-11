/**
 * The filters every log tab offers (ORISO-Admin#1368): Von, Bis, Träger, Beratungsstelle, Typ. They live in
 * the URL query string, so a filtered log is a link that can be shared or reloaded.
 *
 * Von/Bis are plain days (`YYYY-MM-DD`). The log endpoints read a plain day as a whole calendar day in
 * Europe/Berlin and include the whole `to` day, so the Admin sends the picked day as it is.
 */
export interface LogFilters {
    from: string;
    to: string;
    tenantId: number | null;
    agencyId: number | null;
    types: string[];
}

export interface LogListState {
    filters: LogFilters;
    /** 1-based, like every admin table. */
    page: number;
    perPage: number;
}

export const LOG_PAGE_SIZES = [10, 20, 50, 100];
export const DEFAULT_LOG_PER_PAGE = 20;

export const EMPTY_LOG_FILTERS: LogFilters = { from: '', to: '', tenantId: null, agencyId: null, types: [] };

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar day as `YYYY-MM-DD`, else ''. */
const readDay = (value: string | null): string => {
    const match = value ? DAY.exec(value) : null;
    if (!match) return '';
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    return real && year >= 1970 ? (value as string) : '';
};

const readId = (value: string | null): number | null => {
    if (!value || !/^\d+$/.test(value)) return null;
    const id = Number(value);
    return id > 0 ? id : null;
};

export const readLogListState = (params: URLSearchParams): LogListState => {
    const from = readDay(params.get('from'));
    const to = readDay(params.get('to'));
    const page = Number(params.get('page'));
    const perPage = Number(params.get('perPage'));
    return {
        filters: {
            from,
            // Days compare as text; a "to" before "from" would only earn a 400.
            to: from && to && to < from ? '' : to,
            tenantId: readId(params.get('tenantId')),
            agencyId: readId(params.get('agencyId')),
            types: [...new Set(params.getAll('type').filter((type) => /^[A-Z_]+$/.test(type)))],
        },
        page: Number.isInteger(page) && page > 0 ? page : 1,
        perPage: LOG_PAGE_SIZES.includes(perPage) ? perPage : DEFAULT_LOG_PER_PAGE,
    };
};

/** Adds the set filters to `params` the way the log endpoints read them: plain days, `type` repeated. */
export const appendLogFilters = (
    params: URLSearchParams,
    filters: LogFilters,
    { tenant = true, agency = true }: { tenant?: boolean; agency?: boolean } = {},
): URLSearchParams => {
    if (filters.from) params.append('from', filters.from);
    if (filters.to) params.append('to', filters.to);
    if (tenant && filters.tenantId != null) params.append('tenantId', String(filters.tenantId));
    if (agency && filters.agencyId != null) params.append('agencyId', String(filters.agencyId));
    filters.types.forEach((type) => params.append('type', type));
    return params;
};

export const writeLogListState = ({ filters, page, perPage }: LogListState): URLSearchParams => {
    const params = appendLogFilters(new URLSearchParams(), filters);
    if (page > 1) params.set('page', String(page));
    if (perPage !== DEFAULT_LOG_PER_PAGE) params.set('perPage', String(perPage));
    return params;
};

/** Set filters, each once; several types are one filter. Shown on the "Filter" button. */
export const activeFilterCount = (filters: LogFilters): number =>
    [filters.from, filters.to, filters.tenantId, filters.agencyId, filters.types.length > 0].filter(
        (value) => value !== '' && value !== null && value !== false,
    ).length;
