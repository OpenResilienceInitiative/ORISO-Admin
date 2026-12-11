import { useQuery } from '@tanstack/react-query';
import { fetchData, FETCH_ERRORS, FETCH_METHODS } from '../api/fetchData';
import { withUtcInstants } from '../utils/backendInstant';
import { supervisorLogsEndpoint } from '../appConfig';
import { SupervisorLogsResponse } from '../types/supervisorLogs';
import { appendLogFilters, EMPTY_LOG_FILTERS, type LogFilters } from '../pages/Logs/common/logFilters';

interface SupervisorLogsQuery {
    page: number;
    perPage: number;
    filters?: LogFilters;
}

/** `GET /service/users/supervisors/logs`, same filters as the case-handover log (ORISO-Admin#1368). */
export const supervisorLogsUrl = ({ page, perPage, filters = EMPTY_LOG_FILTERS }: SupervisorLogsQuery) => {
    const params = new URLSearchParams({ page: String(page || 1), perPage: String(perPage) });
    return `${supervisorLogsEndpoint}?${appendLogFilters(params, filters).toString()}`;
};

export const useSupervisorLogsData = ({ page, perPage, filters = EMPTY_LOG_FILTERS }: SupervisorLogsQuery) =>
    useQuery<SupervisorLogsResponse>({
        queryKey: ['SUPERVISOR_LOGS', page, perPage, filters],
        queryFn: () =>
            fetchData({
                url: supervisorLogsUrl({ page, perPage, filters }),
                method: FETCH_METHODS.GET,
                skipAuth: false,
                // A 403 stays on the page: the log tab says "keine Berechtigung" itself, without retry.
                responseHandling: [FETCH_ERRORS.FORBIDDEN],
            }).then(withUtcInstants),
        retry: false,
        refetchOnWindowFocus: false,
    });
