import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation, useNavigationType } from 'react-router-dom';
import { describe, expect, it } from 'vite-plus/test';
import { LogScopeContext, type LogScope } from './LogScopeContext';
import { useLogFilters } from './useLogFilters';

const at =
    (entry: string, scope: LogScope = { kind: 'platform', agencyPicker: true }) =>
    ({ children }: { children: ReactNode }) =>
        (
            <MemoryRouter initialEntries={[entry]}>
                <LogScopeContext.Provider value={scope}>{children}</LogScopeContext.Provider>
            </MemoryRouter>
        );

const TYPES = ['GRANTED', 'DENIED'];

const useFiltersAndSearch = () => ({
    filters: useLogFilters({ types: TYPES }),
    search: useLocation().search,
    navigation: useNavigationType(),
});

describe('useLogFilters', () => {
    it('reads a deep link and keeps every change in the URL, back on page 1', () => {
        const { result } = renderHook(useFiltersAndSearch, {
            wrapper: at('/admin/logs/case-handover?type=GRANTED&page=3'),
        });
        expect(result.current.filters.filters.types).toEqual(['GRANTED']);
        expect(result.current.filters.page).toBe(3);

        act(() => result.current.filters.setFilters({ from: '2026-12-01' }));
        expect(result.current.search).toBe('?from=2026-12-01&type=GRANTED');
        expect(result.current.filters.activeCount).toBe(2);

        act(() => result.current.filters.setPage(2));
        expect(result.current.search).toBe('?from=2026-12-01&type=GRANTED&page=2');

        act(() => result.current.filters.reset());
        expect(result.current.search).toBe('');
    });

    it('goes back to page 1 when the page size changes', () => {
        const { result } = renderHook(useFiltersAndSearch, { wrapper: at('/admin/logs?page=4') });
        act(() => result.current.filters.setPerPage(50));
        expect(result.current.search).toBe('?perPage=50');
    });

    it('keeps each change as a history entry, so Back undoes it', () => {
        const { result } = renderHook(useFiltersAndSearch, { wrapper: at('/admin/logs') });
        act(() => result.current.filters.setFilters({ types: ['DENIED'] }));
        expect(result.current.navigation).toBe('PUSH');
    });

    it('ignores a Träger from a shared link for a Träger admin, and types the tab does not know', () => {
        const { result } = renderHook(useFiltersAndSearch, {
            wrapper: at('/admin/logs?tenantId=7&type=GRANTED&type=ADDED', {
                kind: 'traeger',
                tenantName: 'X',
                agencyPicker: true,
            }),
        });
        expect(result.current.filters.filters.tenantId).toBeNull();
        expect(result.current.filters.filters.types).toEqual(['GRANTED']);
        expect(result.current.filters.activeCount).toBe(1);
    });

    it('ignores a Beratungsstelle on a log without one', () => {
        const Probe = () => useLogFilters({ types: TYPES, agencyFilter: false });
        const { result } = renderHook(Probe, { wrapper: at('/admin/logs/inactive-accounts?agencyId=12') });
        expect(result.current.filters.agencyId).toBeNull();
        expect(result.current.activeCount).toBe(0);
    });

    // The Löschen card links here: /admin/logs/configuration?settingKey=… (ORISO-Admin#1368).
    it('reads the setting of a deep link on the Konfiguration tab and ignores a Träger there', () => {
        const Probe = () => useLogFilters({ types: [], agencyFilter: false, tenantFilter: false, settingFilter: true });
        const { result } = renderHook(Probe, {
            wrapper: at('/admin/logs/configuration?settingKey=deletion.chatType.MAIL.readWindow&tenantId=7'),
        });
        expect(result.current.filters.settingKey).toBe('deletion.chatType.MAIL.readWindow');
        expect(result.current.filters.tenantId).toBeNull();
        expect(result.current.activeCount).toBe(1);
    });

    it('ignores a setting key on every other tab', () => {
        const { result } = renderHook(useFiltersAndSearch, {
            wrapper: at('/admin/logs/case-handover?settingKey=deletion.chatType.MAIL.readWindow'),
        });
        expect(result.current.filters.filters.settingKey).toBeUndefined();
        expect(result.current.filters.activeCount).toBe(0);
    });
});
