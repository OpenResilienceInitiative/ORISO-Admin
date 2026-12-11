import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import classNames from 'classnames';
import { useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { FETCH_ERRORS } from '../../../api/fetchData';
import { DashboardEmptyState } from '../../../components/DashboardEmptyState/DashboardEmptyState';
import {
    DataTable,
    DataTableCell,
    DataTableHeader,
    DataTablePagination,
    DataTableRow,
    type DataTableColumn,
} from '../../../components/DataTable';
import { ToneBadge } from '../../../components/UserTable/StatusBadge';
import { useMeasuredListLayout, type ListBands } from '../../../hooks/useMeasuredListLayout';
import { useStickyPageHeaderOffset } from '../../../hooks/useStickyPageHeaderOffset';
import { toIntlLocale } from '../../../utils/language';
import { LOG_PAGE_SIZES } from './logFilters';
import type { LogRow } from './logRows';
import logCards from '../logCards.module.scss';
import styles from './logTable.module.scss';

/**
 * Container widths for the common log table (docs/responsive-tables.md). Checked in Chromium on
 * LogTable.stories.tsx in de-DE, the longest locale, with the longest content: at 900px of list container the
 * six columns fit without a scrollbar (AtTableThreshold), one pixel below every entry becomes a card
 * (JustBelowTableThreshold). There is no middle band, no column can fold into another. Re-check when columns
 * change.
 */
export const LOG_TABLE_BANDS: ListBands = { phoneBelow: 900, wideFrom: 900 };

/** Why a log could not be shown: no permission (403, no retry) is not the same as a failed request. */
export type LogErrorKind = 'forbidden' | 'failed' | null;

export const logErrorKind = (isError: boolean, error: Error | null): LogErrorKind => {
    if (!isError) return null;
    return error?.message === FETCH_ERRORS.FORBIDDEN ? 'forbidden' : 'failed';
};

export interface LogTableProps {
    ariaLabel: string;
    rows: LogRow[];
    total: number;
    loading: boolean;
    error: LogErrorKind;
    onRetry: () => void;
    /** Shown as the empty state's action when filters are set. */
    onResetFilters: () => void;
    hasFilters: boolean;
    /** 1-based. */
    page: number;
    perPage: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (perPage: number) => void;
}

const COLUMN_KEYS = ['time', 'traeger', 'agency', 'actor', 'subject', 'change'] as const;

/**
 * The one table of every log tab (ORISO-Admin#1368, decision 4A): Zeit · Träger · Beratungsstelle · Wer ·
 * Betroffen · Änderung, on the Storybook DataTable. Below the measured width the entries become cards. The
 * header row sticks right below the page's tab bar. States: loading skeleton, empty (with "Filter
 * zurücksetzen"), failed (with "Erneut versuchen") and no permission (no retry).
 */
export const LogTable = ({
    ariaLabel,
    rows,
    total,
    loading,
    error,
    onRetry,
    onResetFilters,
    hasFilters,
    page,
    perPage,
    onPageChange,
    onPageSizeChange,
}: LogTableProps) => {
    const { t, i18n } = useTranslation();
    const containerRef = useRef<HTMLDivElement>(null);
    const layout = useMeasuredListLayout(containerRef, LOG_TABLE_BANDS);
    const stacked = layout === 'phone';
    const stickyTop = useStickyPageHeaderOffset(containerRef);

    const columns: DataTableColumn[] = COLUMN_KEYS.map((key) => ({ key, label: t(`logs.columns.${key}`) }));
    const formatTime = (iso: string | null) =>
        iso
            ? new Date(iso).toLocaleString(toIntlLocale(i18n.language), { dateStyle: 'medium', timeStyle: 'short' })
            : t('logs.values.none');

    const cell = (key: (typeof COLUMN_KEYS)[number], row: LogRow) => {
        switch (key) {
            case 'time':
                return <span className={styles.nowrap}>{formatTime(row.time)}</span>;
            case 'traeger':
                return row.tenant;
            case 'agency':
                return row.agency;
            case 'actor':
                return row.actor;
            case 'subject':
                return row.subject;
            case 'change':
                return (
                    <span className={styles.change}>
                        <ToneBadge tone={row.badge.tone} Icon={row.badge.Icon}>
                            {row.badge.label}
                        </ToneBadge>
                        <span>{row.change}</span>
                        {row.detail && <span className={styles.detail}>{row.detail}</span>}
                    </span>
                );
            default:
                return null;
        }
    };

    // SAFETY: CSSProperties has no index signature for custom properties; the one key is a CSS variable.
    const stickyStyle = { '--log-table-sticky-top': `${stickyTop}px` } as CSSProperties;

    if (error) {
        const forbidden = error === 'forbidden';
        return (
            <div ref={containerRef} className={styles.list} data-testid="log-table" data-state={error}>
                <div role="alert" className={styles.state}>
                    <DashboardEmptyState
                        icon={forbidden ? <LockOutlinedIcon /> : <ErrorOutlineIcon />}
                        title={t(forbidden ? 'logs.denied.title' : 'logs.error.title')}
                        description={t(forbidden ? 'logs.denied.hint' : 'logs.error.hint')}
                        // A missing permission does not come back by asking again.
                        action={forbidden ? undefined : { label: t('logs.error.retry'), onClick: onRetry }}
                    />
                </div>
            </div>
        );
    }

    return (
        <div
            ref={containerRef}
            className={styles.list}
            data-testid="log-table"
            data-layout={layout}
            data-state={loading ? 'loading' : 'ready'}
            style={stickyStyle}
        >
            <output className={styles.count} aria-live="polite">
                {loading ? t('logs.loading') : t('logs.count', { count: total })}
            </output>
            <DataTable
                ariaLabel={ariaLabel}
                className={classNames(styles.table, { [logCards.cards]: stacked })}
                stacked={stacked}
                stickyHeader={!stacked}
                header={<DataTableHeader columns={columns} />}
                loading={loading}
                skeletonColumns={columns.length}
                isEmpty={!loading && rows.length === 0}
                empty={
                    <DashboardEmptyState
                        icon={<InboxOutlinedIcon />}
                        title={t('logs.empty.title')}
                        description={t('logs.empty.hint')}
                        action={hasFilters ? { label: t('logs.empty.reset'), onClick: onResetFilters } : undefined}
                    />
                }
                footer={
                    <DataTablePagination
                        page={page}
                        pageSize={perPage}
                        total={total}
                        pageSizeOptions={LOG_PAGE_SIZES}
                        onPageChange={onPageChange}
                        onPageSizeChange={onPageSizeChange}
                        disabled={loading}
                    />
                }
            >
                {rows.map((row) => (
                    <DataTableRow key={row.id} className={styles.row}>
                        {COLUMN_KEYS.map((key, index) => (
                            <DataTableCell key={key}>
                                <span className={logCards.cellLabel}>{columns[index].label}</span>
                                {cell(key, row)}
                            </DataTableCell>
                        ))}
                    </DataTableRow>
                ))}
            </DataTable>
        </div>
    );
};

export default LogTable;
