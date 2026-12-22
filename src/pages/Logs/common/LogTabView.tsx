import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { HintText } from '../../../components/HintText';
import { LogFilterBar, type LogFilterOption } from '../LogFilterBar';
import { useLogScope } from './LogScopeContext';
import type { LogRow } from './logRows';
import { LogTable, logErrorKind } from './LogTable';
import type { LogFiltersState } from './useLogFilters';
import styles from './logTabView.module.scss';

export interface LogTabViewProps {
    /** Accessible name of the table, usually the tab label. */
    title: string;
    intro: string;
    typeOptions: LogFilterOption[];
    /** False for a log without Beratungsstelle (the inactivity log). */
    agencyFilter?: boolean;
    filters: LogFiltersState;
    query: { isLoading: boolean; isError: boolean; error: Error | null; refetch: () => void };
    rows: LogRow[];
    total: number;
}

/**
 * One log tab in the common pattern (ORISO-Admin#1368): what the log is, whose entries the admin sees, the
 * filter bar and the six-column table. The tab pages only load their entries and map them to rows.
 */
export const LogTabView = ({
    title,
    intro,
    typeOptions,
    agencyFilter = true,
    filters,
    query,
    rows,
    total,
}: LogTabViewProps) => {
    const { t } = useTranslation();
    const scope = useLogScope();

    // A link or a narrower filter can point past the last page: go to the last one, without a history entry.
    const lastPage = Math.max(1, Math.ceil(total / filters.perPage));
    const pastTheEnd = !query.isLoading && !query.isError && total > 0 && filters.page > lastPage;
    useEffect(() => {
        if (pastTheEnd) filters.replacePage(lastPage);
    }, [pastTheEnd, lastPage, filters]);

    let scopeHint: string | null = null;
    if (scope.kind === 'traeger') {
        scopeHint = scope.tenantName
            ? t('logs.scope.traeger', { traeger: scope.tenantName })
            : t('logs.scope.traegerUnnamed');
    } else if (scope.kind === 'agency') {
        scopeHint = t('logs.scope.agency');
    }

    return (
        <section className={styles.view} aria-label={title}>
            <HintText className={styles.intro}>{intro}</HintText>
            {scopeHint && (
                <p className={styles.scope} data-testid="log-scope-hint">
                    {scopeHint}
                </p>
            )}
            <LogFilterBar
                filters={filters.filters}
                onChange={filters.setFilters}
                onReset={filters.reset}
                typeOptions={typeOptions}
                scope={scope}
                agencyFilter={agencyFilter}
            />
            <LogTable
                ariaLabel={title}
                rows={rows}
                total={total}
                loading={query.isLoading}
                error={logErrorKind(query.isError, query.error)}
                onRetry={() => {
                    query.refetch();
                }}
                onResetFilters={filters.reset}
                hasFilters={filters.activeCount > 0}
                hasPeriod={Boolean(filters.filters.from || filters.filters.to)}
                page={filters.page}
                perPage={filters.perPage}
                onPageChange={filters.setPage}
                onPageSizeChange={filters.setPerPage}
            />
        </section>
    );
};

export default LogTabView;
