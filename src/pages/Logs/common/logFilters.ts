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
    /**
     * One setting of the Konfiguration tab (`deletion.chatType.MAIL.readWindow`); the Löschen card links to the
     * tab with it. Unset on every other tab.
     */
    settingKey?: string;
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

/**
 * A complete, real calendar day from 1970 on as `YYYY-MM-DD`, else ''. Chrome reports partial years while the
 * admin types (`0002-12-15`), so a date field commits only what passes here.
 */
const readDay = (value: string | null): string => {
    const match = value ? DAY.exec(value) : null;
    if (!match) return '';
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    return real && year >= 1970 ? match[0] : '';
};

// A dotted setting key as the UserService stores it; anything else in a link is ignored.
const SETTING_KEY = /^[A-Za-z][A-Za-z0-9_.-]{0,119}$/;
const readSettingKey = (value: string | null) => (value && SETTING_KEY.test(value) ? value : undefined);

export const isLogDay = (value: string): boolean => readDay(value) !== '';

const readId = (value: string | null): number | null => {
    if (!value || !/^\d+$/.test(value)) return null;
    const id = Number(value);
    // 309 digits read as Infinity, 17 lose precision: neither names a real Träger or Beratungsstelle.
    return Number.isSafeInteger(id) && id > 0 ? id : null;
};

export const readLogListState = (params: URLSearchParams): LogListState => {
    const from = readDay(params.get('from'));
    const to = readDay(params.get('to'));
    const page = Number(params.get('page'));
    const perPage = Number(params.get('perPage'));
    const filters: LogFilters = {
        from,
        // Days compare as text; a "to" before "from" would only earn a 400.
        to: from && to && to < from ? '' : to,
        tenantId: readId(params.get('tenantId')),
        agencyId: readId(params.get('agencyId')),
        types: [...new Set(params.getAll('type').filter((type) => /^[A-Z_]+$/.test(type)))],
    };
    const settingKey = readSettingKey(params.get('settingKey'));
    if (settingKey) filters.settingKey = settingKey;
    return {
        filters,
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
    if (filters.settingKey) params.append('settingKey', filters.settingKey);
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
    [
        filters.from,
        filters.to,
        filters.tenantId,
        filters.agencyId,
        filters.types.length > 0,
        filters.settingKey ?? '',
    ].filter((value) => value !== '' && value !== null && value !== false).length;

/** What a tab and the signed-in admin can filter by (ORISO-Admin#1368). */
export interface LogFilterSupport {
    /** False for Träger and Beratungsstellen-Admins: the server holds them to their own Träger. */
    tenant: boolean;
    /** False for a log without Beratungsstelle (the inactivity log). */
    agency: boolean;
    /** The types this log knows. */
    types: readonly string[];
    /** True only for the Konfiguration tab, which filters by one setting. */
    setting?: boolean;
}

/**
 * Drops what does not apply here: a Träger from a link a platform admin shared, a Beratungsstelle on a log
 * without one, a type of another tab. Neither the request nor the count on the "Filter" button sees them.
 */
export const scopeLogFilters = (filters: LogFilters, support: LogFilterSupport): LogFilters => {
    const scoped: LogFilters = {
        from: filters.from,
        to: filters.to,
        tenantId: support.tenant ? filters.tenantId : null,
        agencyId: support.agency ? filters.agencyId : null,
        types: filters.types.filter((type) => support.types.includes(type)),
    };
    if (support.setting && filters.settingKey) scoped.settingKey = filters.settingKey;
    return scoped;
};
