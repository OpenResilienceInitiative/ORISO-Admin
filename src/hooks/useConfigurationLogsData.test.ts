import { describe, expect, it } from 'vite-plus/test';
import { configurationChangesEndpoint } from '../appConfig';
import { EMPTY_LOG_FILTERS } from '../pages/Logs/common/logFilters';
import { configurationLogsUrl, toConfigurationChanges } from './useConfigurationLogsData';

const query = (url: string) => new URL(url, 'https://admin.example').searchParams;

describe('configurationLogsUrl', () => {
    it('targets the UserService configuration log', () => {
        expect(configurationChangesEndpoint).toMatch(/\/service\/useradmin\/configuration-changes$/);
        expect(configurationLogsUrl({ page: 1, perPage: 20 })).toMatch(
            /\/service\/useradmin\/configuration-changes\?page=1&perPage=20$/,
        );
    });

    it('sends 1-based pages and clamps the page size to what the server takes', () => {
        expect(query(configurationLogsUrl({ page: 3, perPage: 50 })).get('page')).toBe('3');
        expect(query(configurationLogsUrl({ page: 0, perPage: 500 })).get('page')).toBe('1');
        expect(query(configurationLogsUrl({ page: 1, perPage: 500 })).get('perPage')).toBe('200');
    });

    // The UserService answers 400 to page > 100000; a huge page in a link is not a refused filter.
    it('clamps the page to what the server takes', () => {
        expect(query(configurationLogsUrl({ page: 100_000, perPage: 20 })).get('page')).toBe('100000');
        expect(query(configurationLogsUrl({ page: 2_000_000, perPage: 20 })).get('page')).toBe('100000');
    });

    it('sends the setting key of a deep link', () => {
        const params = query(
            configurationLogsUrl({
                page: 1,
                perPage: 20,
                filters: { ...EMPTY_LOG_FILTERS, settingKey: 'deletion.chatType.MAIL.readWindow' },
            }),
        );
        expect(params.get('settingKey')).toBe('deletion.chatType.MAIL.readWindow');
    });

    // The endpoint takes instants, not days: Von and Bis stay whole Berlin days, as on every other log tab.
    it('sends Von and Bis as Berlin day bounds, Bis including its whole day', () => {
        const params = query(
            configurationLogsUrl({
                page: 1,
                perPage: 20,
                filters: { ...EMPTY_LOG_FILTERS, from: '2026-12-01', to: '2026-12-11' },
            }),
        );
        expect(params.get('from')).toBe('2026-11-30T23:00:00.000Z');
        expect(params.get('to')).toBe('2026-12-11T23:00:00.000Z');
    });

    it('never sends a Träger, Beratungsstelle or type: the settings are global', () => {
        const params = query(
            configurationLogsUrl({
                page: 1,
                perPage: 20,
                filters: { ...EMPTY_LOG_FILTERS, tenantId: 3, agencyId: 12, types: ['GRANTED'] },
            }),
        );
        expect([...params.keys()]).toEqual(['page', 'perPage']);
    });
});

describe('toConfigurationChanges', () => {
    it('keeps entries and total', () => {
        const entry = {
            id: 1,
            changedAt: '2026-12-11T10:00:00Z',
            settingKey: 'deletion.chatType.MAIL.readWindow',
            settingGroup: 'DELETION',
            changedBy: { displayName: 'Abe Simpson', role: 'PLATFORM_ADMIN' },
            oldValue: 'P14D',
            newValue: 'P30D',
            appliesTo: 'NEW_ADVICE_SEEKERS',
            preset: null,
        };
        expect(toConfigurationChanges({ data: [entry], total: 7 })).toEqual({ entries: [entry], total: 7 });
    });

    it('reads an empty or partial body as no changes', () => {
        expect(toConfigurationChanges(undefined)).toEqual({ entries: [], total: 0 });
        expect(toConfigurationChanges({})).toEqual({ entries: [], total: 0 });
    });
});
