import { describe, expect, it } from 'vite-plus/test';
import {
    EMPTY_LOG_FILTERS,
    activeFilterCount,
    appendLogFilters,
    readLogListState,
    writeLogListState,
} from './logFilters';

const params = (query: string) => new URLSearchParams(query);

describe('readLogListState', () => {
    it('reads nothing as no filters, page 1 and 20 per page', () => {
        expect(readLogListState(params(''))).toEqual({ filters: EMPTY_LOG_FILTERS, page: 1, perPage: 20 });
    });

    it('reads every filter from the query string, types repeated', () => {
        expect(
            readLogListState(
                params(
                    'from=2026-12-01&to=2026-12-11&tenantId=3&agencyId=12&type=GRANTED&type=DENIED&page=2&perPage=50',
                ),
            ),
        ).toEqual({
            filters: { from: '2026-12-01', to: '2026-12-11', tenantId: 3, agencyId: 12, types: ['GRANTED', 'DENIED'] },
            page: 2,
            perPage: 50,
        });
    });

    it('drops values a hand-edited link could carry that the server would refuse', () => {
        expect(
            readLogListState(params('from=01.12.2026&to=2026-13-40&tenantId=abc&agencyId=-1&page=0&perPage=7')),
        ).toEqual({ filters: EMPTY_LOG_FILTERS, page: 1, perPage: 20 });
    });

    it('drops a "to" that lies before "from", which the server would answer with 400', () => {
        expect(readLogListState(params('from=2026-12-10&to=2026-12-01')).filters).toEqual({
            ...EMPTY_LOG_FILTERS,
            from: '2026-12-10',
        });
    });
});

describe('writeLogListState', () => {
    it('writes only what differs from the defaults, so a plain tab link stays plain', () => {
        expect(writeLogListState({ filters: EMPTY_LOG_FILTERS, page: 1, perPage: 20 }).toString()).toBe('');
    });

    it('round-trips every filter', () => {
        const state = {
            filters: { from: '2026-12-01', to: '2026-12-11', tenantId: 3, agencyId: 12, types: ['ADDED', 'REPLACED'] },
            page: 3,
            perPage: 50,
        };
        expect(readLogListState(writeLogListState(state))).toEqual(state);
    });
});

describe('appendLogFilters', () => {
    const filters = { from: '2026-12-01', to: '2026-12-11', tenantId: 3, agencyId: 12, types: ['A', 'B'] };

    it('sends plain days and repeats type, as the log endpoints expect', () => {
        const query = new URLSearchParams();
        appendLogFilters(query, filters);
        expect(query.toString()).toBe('from=2026-12-01&to=2026-12-11&tenantId=3&agencyId=12&type=A&type=B');
    });

    it('leaves out the Träger and Beratungsstelle a log cannot filter by', () => {
        const query = new URLSearchParams();
        appendLogFilters(query, filters, { tenant: false, agency: false });
        expect(query.toString()).toBe('from=2026-12-01&to=2026-12-11&type=A&type=B');
    });

    it('sends nothing for empty filters', () => {
        const query = new URLSearchParams();
        appendLogFilters(query, EMPTY_LOG_FILTERS);
        expect(query.toString()).toBe('');
    });
});

describe('activeFilterCount', () => {
    it('counts each set filter once, all types as one', () => {
        expect(activeFilterCount(EMPTY_LOG_FILTERS)).toBe(0);
        expect(activeFilterCount({ from: '2026-12-01', to: '', tenantId: 3, agencyId: null, types: ['A', 'B'] })).toBe(
            3,
        );
    });
});
