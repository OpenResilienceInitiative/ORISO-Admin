import { useQuery } from '@tanstack/react-query';
import { fetchData, FETCH_ERRORS, FETCH_METHODS } from '../api/fetchData';
import { withUtcInstants } from '../utils/backendInstant';
import { caseHandoverLogsEndpoint } from '../appConfig';
import { CaseHandoverLogsResponse } from '../types/caseHandoverLogs';
import { appendLogFilters, EMPTY_LOG_FILTERS, type LogFilters } from '../pages/Logs/common/logFilters';

interface CaseHandoverLogsQuery {
    page: number;
    perPage: number;
    filters?: LogFilters;
}

/** `GET /service/users/case-handover/logs` with the common log filters (ORISO-Admin#1368). */
export const caseHandoverLogsUrl = ({ page, perPage, filters = EMPTY_LOG_FILTERS }: CaseHandoverLogsQuery) => {
    const params = new URLSearchParams({ page: String(page || 1), perPage: String(perPage) });
    return `${caseHandoverLogsEndpoint}?${appendLogFilters(params, filters).toString()}`;
};

export const useCaseHandoverLogsData = ({ page, perPage, filters = EMPTY_LOG_FILTERS }: CaseHandoverLogsQuery) =>
    useQuery<CaseHandoverLogsResponse>({
        queryKey: ['CASE_HANDOVER_LOGS', page, perPage, filters],
        queryFn: () =>
            fetchData({
                url: caseHandoverLogsUrl({ page, perPage, filters }),
                method: FETCH_METHODS.GET,
                skipAuth: false,
                // A 403 stays on the page ("Keine Berechtigung", no retry); a 400 is a refused filter (ORISO-Admin#1368).
                responseHandling: [FETCH_ERRORS.FORBIDDEN, FETCH_ERRORS.BAD_REQUEST],
            }).then(withUtcInstants),
        retry: false,
        refetchOnWindowFocus: false,
    });
