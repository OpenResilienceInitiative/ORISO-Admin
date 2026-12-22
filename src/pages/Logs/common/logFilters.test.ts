import { describe, expect, it } from 'vite-plus/test';
import {
    EMPTY_LOG_FILTERS,
    activeFilterCount,
    appendLogFilters,
    isLogDay,
    readLogListState,
    scopeLogFilters,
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

    it('drops IDs that are not safe positive integers (309 digits read as Infinity)', () => {
        const huge = '9'.repeat(309);
        const state = readLogListState(params(`tenantId=${huge}&agencyId=9007199254740993`));
        expect(state.filters.tenantId).toBeNull();
        expect(state.filters.agencyId).toBeNull();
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

describe('isLogDay', () => {
    // Chrome reports partial years while typing (de-DE): 0002-12-15, 0020-12-15, 0202-12-15, 2026-12-15.
    it('accepts only a complete, real day from 1970 on', () => {
        expect(['0002-12-15', '0202-12-15', '2026-02-30', '', '15.12.2026'].map(isLogDay)).toEqual([
            false,
            false,
            false,
            false,
            false,
        ]);
        expect(isLogDay('2026-12-15')).toBe(true);
    });
});

describe('scopeLogFilters', () => {
    const shared = { from: '', to: '', tenantId: 7, agencyId: 12, types: ['GRANTED', 'BOGUS'] };

    // ORISO-Admin#1368: a link shared by a platform admin must not narrow a Träger admin's list to nothing.
    it('drops a Träger for admins held to their own, and a Beratungsstelle on logs without one', () => {
        expect(scopeLogFilters(shared, { tenant: false, agency: false, types: ['GRANTED'] })).toEqual({
            ...shared,
            tenantId: null,
            agencyId: null,
            types: ['GRANTED'],
        });
    });

    it('keeps every filter the log and the admin support', () => {
        expect(scopeLogFilters(shared, { tenant: true, agency: true, types: ['GRANTED', 'BOGUS'] })).toEqual(shared);
    });
});

// ORISO-Admin#1368: the Konfiguration tab filters by one setting; the Löschen card links to it by key.
describe('settingKey', () => {
    it('reads, writes, sends and counts a setting key from a deep link', () => {
        const state = readLogListState(params('settingKey=deletion.chatType.MAIL.readWindow'));
        expect(state.filters.settingKey).toBe('deletion.chatType.MAIL.readWindow');
        expect(writeLogListState(state).toString()).toBe('settingKey=deletion.chatType.MAIL.readWindow');
        expect(appendLogFilters(new URLSearchParams(), state.filters).toString()).toBe(
            'settingKey=deletion.chatType.MAIL.readWindow',
        );
        expect(activeFilterCount(state.filters)).toBe(1);
    });

    it('drops a setting key that is not a plain dotted key', () => {
        expect(readLogListState(params('settingKey=%3Cscript%3E')).filters.settingKey).toBeUndefined();
        expect(readLogListState(params(`settingKey=${'a'.repeat(121)}`)).filters.settingKey).toBeUndefined();
        expect(readLogListState(params('settingKey=')).filters.settingKey).toBeUndefined();
    });

    it('is dropped on every log that does not filter by setting', () => {
        const filters = { ...EMPTY_LOG_FILTERS, settingKey: 'deletion.deletedAdviceSeekerNotice' };
        expect(scopeLogFilters(filters, { tenant: true, agency: true, types: [] }).settingKey).toBeUndefined();
        expect(scopeLogFilters(filters, { tenant: true, agency: true, types: [], setting: true }).settingKey).toBe(
            'deletion.deletedAdviceSeekerNotice',
        );
    });
});
