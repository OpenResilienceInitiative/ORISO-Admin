import { useQuery } from '@tanstack/react-query';
import { fetchData, FETCH_ERRORS, FETCH_METHODS } from '../api/fetchData';
import { withUtcInstants } from '../utils/backendInstant';
import { caseSharingChangesEndpoint } from '../appConfig';
import { CaseSharingChangesResponse } from '../types/caseSharingLogs';
import { appendLogFilters, EMPTY_LOG_FILTERS, type LogFilters } from '../pages/Logs/common/logFilters';

interface CaseSharingLogsQuery {
    /** 1-based, like every admin table; the AgencyService counts pages from 0. */
    page: number;
    perPage: number;
    filters?: LogFilters;
}

// The AgencyService answers 400 to perPage > 100 or a negative page, so both are clamped here.
export const caseSharingLogsUrl = ({ page, perPage, filters = EMPTY_LOG_FILTERS }: CaseSharingLogsQuery) => {
    const params = new URLSearchParams({
        page: String(Math.max(page, 1) - 1),
        perPage: String(Math.min(Math.max(perPage, 1), 100)),
    });
    return `${caseSharingChangesEndpoint}?${appendLogFilters(params, filters).toString()}`;
};

/** Never undefined lists: an empty or partial body reads as "no changes yet". */
export const toCaseSharingChanges = (body: Partial<CaseSharingChangesResponse> | null | undefined) => {
    const entries = Array.isArray(body?.entries) ? body.entries : [];
    return { entries, total: typeof body?.total === 'number' ? body.total : entries.length };
};

export const useCaseSharingLogsData = ({ page, perPage, filters = EMPTY_LOG_FILTERS }: CaseSharingLogsQuery) =>
    useQuery({
        queryKey: ['CASE_SHARING_LOGS', page, perPage, filters],
        queryFn: () =>
            fetchData({
                url: caseSharingLogsUrl({ page, perPage, filters }),
                method: FETCH_METHODS.GET,
                skipAuth: false,
                responseHandling: [FETCH_ERRORS.FORBIDDEN, FETCH_ERRORS.BAD_REQUEST],
            })
                .then(withUtcInstants)
                .then(toCaseSharingChanges),
        retry: false,
        refetchOnWindowFocus: false,
    });
