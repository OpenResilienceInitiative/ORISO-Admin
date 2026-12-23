import { describe, expect, it } from 'vite-plus/test';
import {
    caseHandoverLogsEndpoint,
    caseSharingChangesEndpoint,
    inactiveAccountAuditLogsEndpoint,
    supervisorLogsEndpoint,
} from '../appConfig';
import { EMPTY_LOG_FILTERS } from '../pages/Logs/common/logFilters';
import { caseHandoverLogsUrl } from './useCaseHandoverLogsData';
import { caseSharingLogsUrl } from './useCaseSharingLogsData';
import { inactiveAccountAuditLogsUrl } from './useInactiveAccountAuditLogsData';
import { supervisorLogsUrl } from './useSupervisorLogsData';

// ORISO-Admin#1368: every log tab sends the same filters, plain days and `type` repeated.
const FILTERS = { from: '2026-12-01', to: '2026-12-11', tenantId: 3, agencyId: 12, types: ['A', 'B'] };

describe('log query URLs', () => {
    it('Fallübergaben: 1-based page plus every filter', () => {
        expect(caseHandoverLogsUrl({ page: 2, perPage: 20, filters: FILTERS })).toBe(
            `${caseHandoverLogsEndpoint}?page=2&perPage=20&from=2026-12-01&to=2026-12-11&tenantId=3&agencyId=12&type=A&type=B`,
        );
        expect(caseHandoverLogsUrl({ page: 1, perPage: 20, filters: EMPTY_LOG_FILTERS })).toBe(
            `${caseHandoverLogsEndpoint}?page=1&perPage=20`,
        );
    });

    it('Supervision: same parameters as Fallübergaben', () => {
        expect(supervisorLogsUrl({ page: 1, perPage: 50, filters: FILTERS })).toBe(
            `${supervisorLogsEndpoint}?page=1&perPage=50&from=2026-12-01&to=2026-12-11&tenantId=3&agencyId=12&type=A&type=B`,
        );
    });

    it('Fallteilung: the AgencyService counts pages from 0 and caps perPage at 100', () => {
        expect(caseSharingLogsUrl({ page: 3, perPage: 500, filters: FILTERS })).toBe(
            `${caseSharingChangesEndpoint}?page=2&perPage=100&from=2026-12-01&to=2026-12-11&tenantId=3&agencyId=12&type=A&type=B`,
        );
        expect(caseSharingLogsUrl({ page: 0, perPage: 0, filters: EMPTY_LOG_FILTERS })).toBe(
            `${caseSharingChangesEndpoint}?page=0&perPage=1`,
        );
    });

    it('Inaktivität: no Beratungsstelle filter, the account role goes in `type`', () => {
        expect(inactiveAccountAuditLogsUrl({ page: 1, perPage: 20, filters: FILTERS })).toBe(
            `${inactiveAccountAuditLogsEndpoint}?page=1&perPage=20&from=2026-12-01&to=2026-12-11&tenantId=3&type=A&type=B`,
        );
    });
});
