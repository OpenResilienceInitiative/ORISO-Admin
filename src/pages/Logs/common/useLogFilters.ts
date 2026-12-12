import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLogScope } from './LogScopeContext';
import {
    EMPTY_LOG_FILTERS,
    activeFilterCount,
    readLogListState,
    scopeLogFilters,
    writeLogListState,
    type LogFilters,
    type LogListState,
} from './logFilters';

export interface UseLogFiltersOptions {
    /** The types this tab knows; others in the URL are ignored. */
    types: readonly string[];
    /** False for a log without Beratungsstelle (the inactivity log). */
    agencyFilter?: boolean;
    /** False for a log of global settings (the Konfiguration tab): a Träger from a link is ignored. */
    tenantFilter?: boolean;
    /** True for the Konfiguration tab: it filters by one setting (`settingKey`). */
    settingFilter?: boolean;
}

/**
 * The filter, page and page size of a log tab, kept in the URL query string (ORISO-Admin#1368): a filtered
 * log can be linked and reloaded, and every change is a history entry, so Back undoes it. A changed filter
 * goes back to page 1. What does not apply to this tab or admin (see `scopeLogFilters`) is ignored.
 *
 * `useListQuery` only carries the list name search (`q`), so the log state has its own reader and writer.
 */
export const useLogFilters = ({
    types,
    agencyFilter = true,
    tenantFilter = true,
    settingFilter = false,
}: UseLogFiltersOptions) => {
    const [searchParams, setSearchParams] = useSearchParams();
    const scope = useLogScope();
    const tenant = tenantFilter && scope.kind === 'platform';
    const state = useMemo(() => {
        const read = readLogListState(searchParams);
        return {
            ...read,
            filters: scopeLogFilters(read.filters, { tenant, agency: agencyFilter, types, setting: settingFilter }),
        };
    }, [searchParams, tenant, agencyFilter, types, settingFilter]);

    const write = useCallback(
        (next: LogListState, replace = false) => setSearchParams(writeLogListState(next), { replace }),
        [setSearchParams],
    );

    return {
        ...state,
        activeCount: activeFilterCount(state.filters),
        setFilters: (next: Partial<LogFilters>) => write({ ...state, filters: { ...state.filters, ...next }, page: 1 }),
        setPage: (page: number) => write({ ...state, page }),
        /** For a correction the admin did not ask for (a page past the end): no history entry. */
        replacePage: (page: number) => write({ ...state, page }, true),
        setPerPage: (perPage: number) => write({ ...state, perPage, page: 1 }),
        reset: () => write({ ...state, filters: EMPTY_LOG_FILTERS, page: 1 }),
    };
};

export type LogFiltersState = ReturnType<typeof useLogFilters>;
