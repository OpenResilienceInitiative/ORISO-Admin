import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import FilterAltOffOutlinedIcon from '@mui/icons-material/FilterAltOffOutlined';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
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

/**
 * Why a log could not be shown (CLAUDE.md: tell the causes apart): no permission (403, no retry), a filter the
 * server refused (400, reset the filters), an expired session (401) and anything else (retry).
 */
export type LogErrorKind = 'forbidden' | 'refused' | 'session' | 'failed' | null;

const ERROR_KINDS = new Map<string, LogErrorKind>([
    [FETCH_ERRORS.FORBIDDEN, 'forbidden'],
    [FETCH_ERRORS.BAD_REQUEST, 'refused'],
    [FETCH_ERRORS.UNAUTHORIZED, 'session'],
]);

export const logErrorKind = (isError: boolean, error: Error | null): LogErrorKind => {
    if (!isError) return null;
    return ERROR_KINDS.get(error?.message ?? '') ?? 'failed';
};

const ERROR_STATES = {
    forbidden: { title: 'logs.denied.title', hint: 'logs.denied.hint', Icon: LockOutlinedIcon },
    refused: { title: 'logs.refused.title', hint: 'logs.refused.hint', Icon: FilterAltOffOutlinedIcon },
    session: { title: 'logs.session.title', hint: 'logs.session.hint', Icon: LockOutlinedIcon },
    failed: { title: 'logs.error.title', hint: 'logs.error.hint', Icon: ErrorOutlineIcon },
} as const;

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
    /** Von or Bis is set: only then does the empty state speak of "the chosen period". */
    hasPeriod?: boolean;
    /** 1-based. */
    page: number;
    perPage: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (perPage: number) => void;
    /**
     * Other names for single columns, already translated. The Konfiguration tab names the place columns after
     * what a global setting is: Bereich, Einstellung, Gilt für.
     */
    columnLabels?: Partial<Record<LogColumnKey, string>>;
    /** Another text for the empty state, already translated; the "Filter zurücksetzen" action stays. */
    emptyMessage?: { title: string; hint: string };
}

const COLUMN_KEYS = ['time', 'traeger', 'agency', 'actor', 'subject', 'change'] as const;
export type LogColumnKey = (typeof COLUMN_KEYS)[number];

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
    hasPeriod = false,
    page,
    perPage,
    onPageChange,
    onPageSizeChange,
    columnLabels,
    emptyMessage,
}: LogTableProps) => {
    const { t, i18n } = useTranslation();
    const containerRef = useRef<HTMLDivElement>(null);
    const layout = useMeasuredListLayout(containerRef, LOG_TABLE_BANDS);
    const stacked = layout === 'phone';
    const stickyTop = useStickyPageHeaderOffset(containerRef);

    const columns: DataTableColumn[] = COLUMN_KEYS.map((key) => ({
        key,
        label: columnLabels?.[key] ?? t(`logs.columns.${key}`),
    }));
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
        const { title, hint, Icon } = ERROR_STATES[error];
        // Asking again brings back neither a permission nor a session; a refused filter needs other filters.
        const actions = {
            failed: { label: t('logs.error.retry'), onClick: onRetry },
            refused: { label: t('logs.empty.reset'), onClick: onResetFilters },
        } as const;
        return (
            <div ref={containerRef} className={styles.list} data-testid="log-table" data-state={error}>
                <div role="alert" className={styles.state}>
                    <DashboardEmptyState
                        icon={<Icon />}
                        title={t(title)}
                        description={t(hint)}
                        action={error === 'failed' || error === 'refused' ? actions[error] : undefined}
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
                        icon={emptyMessage ? <InfoOutlinedIcon /> : <InboxOutlinedIcon />}
                        title={emptyMessage?.title ?? t(hasPeriod ? 'logs.empty.title' : 'logs.empty.titleAny')}
                        description={emptyMessage?.hint ?? t('logs.empty.hint')}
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
