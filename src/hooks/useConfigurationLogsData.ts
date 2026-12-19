import { useQuery } from '@tanstack/react-query';
import { fetchData, FETCH_ERRORS, FETCH_METHODS } from '../api/fetchData';
import { configurationChangesEndpoint } from '../appConfig';
import type { ConfigurationChangesResponse } from '../types/configurationLogs';
import { berlinDayEnd, berlinDayStart } from '../utils/berlinDay';
import { withUtcInstants } from '../utils/backendInstant';
import { EMPTY_LOG_FILTERS, type LogFilters } from '../pages/Logs/common/logFilters';

interface ConfigurationLogsQuery {
    /** 1-based, like the endpoint. */
    page: number;
    perPage: number;
    filters?: LogFilters;
}

// The UserService answers 400 to perPage > 200 and to page > 100000.
const MAX_PER_PAGE = 200;
const MAX_PAGE = 100_000;

/**
 * `GET /service/useradmin/configuration-changes` (ORISO-UserService#1941). Unlike the other log endpoints it
 * takes instants: Von is sent as the start of that Berlin day, Bis as the start of the next one (exclusive),
 * so both keep the meaning they have on every log tab. The settings are global: no Träger, Beratungsstelle
 * or type is sent.
 */
export const configurationLogsUrl = ({ page, perPage, filters = EMPTY_LOG_FILTERS }: ConfigurationLogsQuery) => {
    const params = new URLSearchParams({
        page: String(Math.min(Math.max(page, 1), MAX_PAGE)),
        perPage: String(Math.min(Math.max(perPage, 1), MAX_PER_PAGE)),
    });
    if (filters.settingKey) params.append('settingKey', filters.settingKey);
    if (filters.from) params.append('from', berlinDayStart(filters.from));
    if (filters.to) params.append('to', berlinDayEnd(filters.to));
    return `${configurationChangesEndpoint}?${params.toString()}`;
};

/** Never undefined lists: an empty or partial body reads as "no changes yet". */
export const toConfigurationChanges = (body: Partial<ConfigurationChangesResponse> | null | undefined) => {
    const entries = Array.isArray(body?.data) ? body.data : [];
    const total = Number(body?.total);
    return { entries, total: body?.total != null && Number.isInteger(total) ? total : entries.length };
};

export const useConfigurationLogsData = ({ page, perPage, filters = EMPTY_LOG_FILTERS }: ConfigurationLogsQuery) =>
    useQuery({
        queryKey: ['CONFIGURATION_LOGS', page, perPage, filters],
        queryFn: () =>
            fetchData({
                url: configurationLogsUrl({ page, perPage, filters }),
                method: FETCH_METHODS.GET,
                skipAuth: false,
                // A 403 stays on the page ("Keine Berechtigung", no retry); a 400 is a refused filter.
                responseHandling: [FETCH_ERRORS.FORBIDDEN, FETCH_ERRORS.BAD_REQUEST],
            })
                .then(withUtcInstants)
                .then(toConfigurationChanges),
        retry: false,
        refetchOnWindowFocus: false,
    });
