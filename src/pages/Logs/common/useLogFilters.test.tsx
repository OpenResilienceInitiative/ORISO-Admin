import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vite-plus/test';
import { useLogFilters } from './useLogFilters';

const at =
    (entry: string) =>
    ({ children }: { children: ReactNode }) =>
        <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>;

const useFiltersAndSearch = () => ({ filters: useLogFilters(), search: useLocation().search });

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
});
