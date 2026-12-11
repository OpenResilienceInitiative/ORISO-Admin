import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    EMPTY_LOG_FILTERS,
    activeFilterCount,
    readLogListState,
    writeLogListState,
    type LogFilters,
    type LogListState,
} from './logFilters';

/**
 * The filter, page and page size of a log tab, kept in the URL query string (ORISO-Admin#1368): a filtered
 * log can be linked, reloaded and taken back with the browser. Changing a filter goes back to page 1.
 */
export const useLogFilters = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const state = useMemo(() => readLogListState(searchParams), [searchParams]);

    const write = useCallback(
        (next: LogListState) => setSearchParams(writeLogListState(next), { replace: true }),
        [setSearchParams],
    );

    return {
        ...state,
        activeCount: activeFilterCount(state.filters),
        setFilters: (next: Partial<LogFilters>) => write({ ...state, filters: { ...state.filters, ...next }, page: 1 }),
        setPage: (page: number) => write({ ...state, page }),
        setPerPage: (perPage: number) => write({ ...state, perPage, page: 1 }),
        reset: () => write({ ...state, filters: EMPTY_LOG_FILTERS, page: 1 }),
    };
};

export type LogFiltersState = ReturnType<typeof useLogFilters>;
