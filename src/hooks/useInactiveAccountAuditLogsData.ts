import { useQuery } from '@tanstack/react-query';
import { fetchData, FETCH_ERRORS, FETCH_METHODS } from '../api/fetchData';
import { withUtcInstants } from '../utils/backendInstant';
import { inactiveAccountAuditLogsEndpoint } from '../appConfig';
import { InactiveAccountAuditLogsResponse } from '../types/inactiveAccountAuditLogs';
import { appendLogFilters, EMPTY_LOG_FILTERS, type LogFilters } from '../pages/Logs/common/logFilters';

interface InactiveAccountAuditLogsQuery {
    page: number;
    perPage: number;
    filters?: LogFilters;
}

/**
 * `GET /service/users/inactive-accounts/audit-logs` (ORISO-Admin#1368). The log has no Beratungsstelle, so
 * no `agencyId`; `type` is the account role (ASKER, CONSULTANT, ADMIN).
 */
export const inactiveAccountAuditLogsUrl = ({
    page,
    perPage,
    filters = EMPTY_LOG_FILTERS,
}: InactiveAccountAuditLogsQuery) => {
    const params = new URLSearchParams({ page: String(page || 1), perPage: String(perPage) });
    return `${inactiveAccountAuditLogsEndpoint}?${appendLogFilters(params, filters, { agency: false }).toString()}`;
};

export const useInactiveAccountAuditLogsData = ({
    page,
    perPage,
    filters = EMPTY_LOG_FILTERS,
}: InactiveAccountAuditLogsQuery) =>
    useQuery<InactiveAccountAuditLogsResponse>({
        queryKey: ['INACTIVE_ACCOUNT_AUDIT_LOGS', page, perPage, filters],
        queryFn: () =>
            fetchData({
                url: inactiveAccountAuditLogsUrl({ page, perPage, filters }),
                method: FETCH_METHODS.GET,
                skipAuth: false,
                // A 403 stays on the page ("Keine Berechtigung", no retry); a 400 is a refused filter (ORISO-Admin#1368).
                responseHandling: [FETCH_ERRORS.FORBIDDEN, FETCH_ERRORS.BAD_REQUEST],
            }).then(withUtcInstants),
        retry: false,
        refetchOnWindowFocus: false,
    });
