import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import classNames from 'classnames';
import { useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { AdminEmpty } from '../../../components/AdminEmpty';
import {
    DataTable,
    DataTableCell,
    DataTableHeader,
    DataTablePagination,
    DataTableRow,
    type DataTableColumn,
} from '../../../components/DataTable';
import { Notify } from '../../../components/Notify';
import { ToneBadge, type BadgeTone } from '../../../components/UserTable/StatusBadge';
import { FETCH_ERRORS } from '../../../api/fetchData';
import { useCaseHandoverLogsData } from '../../../hooks/useCaseHandoverLogsData';
import { useMeasuredListLayout } from '../../../hooks/useMeasuredListLayout';
import { useStickyPageHeaderOffset } from '../../../hooks/useStickyPageHeaderOffset';
import { CaseHandoverLogEntry } from '../../../types/caseHandoverLogs';
import { toIntlLocale } from '../../../utils/language';
import { reasonTranslationKey } from '../../../components/Tenants/AppSettings/PermissionsSettings/CaseHandoverCard/caseHandoverCardUtils';
import logCards from '../logCards.module.scss';
import { CASE_HANDOVER_LIST_BANDS } from './caseHandoverListBands';
import {
    auditOutcomeColor,
    auditOutcomeTranslationKey,
    statusColor,
    statusTranslationKey,
    type CaseHandoverTagColor,
} from './caseHandoverLogLabels';
import styles from './caseHandoverLogs.module.scss';

/** The shared tonal badge (account status look): the word carries the meaning, the icon repeats it. */
const BADGE: Record<CaseHandoverTagColor, { tone: BadgeTone; Icon: typeof CheckIcon }> = {
    green: { tone: 'active', Icon: CheckIcon },
    gold: { tone: 'pending', Icon: HourglassEmptyOutlinedIcon },
    blue: { tone: 'pending', Icon: HourglassEmptyOutlinedIcon },
    red: { tone: 'ended', Icon: CloseIcon },
    default: { tone: 'ended', Icon: CloseIcon },
};

const Badge = ({ color, children }: { color: CaseHandoverTagColor; children: string }) => {
    const { tone, Icon } = BADGE[color];
    return (
        <ToneBadge tone={tone} Icon={Icon}>
            {children}
        </ToneBadge>
    );
};

const PAGE_SIZES = [10, 20, 50, 100];

/** Results only: the audit trail of case-handover requests (who, when, reason,
 *  outcome — 2026-07-04 decision, see ORISO-UserService/CONTEXT.md). The reason
 *  policies are configured under Einstellungen → Berechtigungen.
 *
 *  Built on the Storybook DataTable like the other log tabs: one semantic table,
 *  one scroll container. The former antd table split its header into a second
 *  scroll container, which drew a dark frame over the rows while scrolling. */
export const CaseHandoverLogsPage = () => {
    const { t, i18n } = useTranslation();
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(20);
    const { data, isLoading, isError, error } = useCaseHandoverLogsData({ page, perPage });
    const isForbidden = error instanceof Error && error.message === FETCH_ERRORS.FORBIDDEN;
    const errorText = t(isForbidden ? 'caseHandoverLogs.error.forbidden' : 'notify.tile.notLoaded');

    const containerRef = useRef<HTMLDivElement>(null);
    const layout = useMeasuredListLayout(containerRef, CASE_HANDOVER_LIST_BANDS);
    const stacked = layout === 'phone';
    // The header row sticks to the page scroll, right below the page's own tab bar.
    const stickyTop = useStickyPageHeaderOffset(containerRef);

    const columns: DataTableColumn[] = [
        { key: 'createdAt', label: t('caseHandoverLogs.table.createdAt') },
        { key: 'status', label: t('caseHandoverLogs.table.status') },
        { key: 'sessionId', label: t('caseHandoverLogs.table.sessionId') },
        { key: 'requester', label: t('caseHandoverLogs.table.requester') },
        { key: 'previous', label: t('caseHandoverLogs.table.previous') },
        { key: 'reason', label: t('caseHandoverLogs.table.reason') },
        { key: 'auditOutcome', label: t('caseHandoverLogs.table.auditOutcome') },
    ];

    const renderCell = (key: string, row: CaseHandoverLogEntry) => {
        switch (key) {
            case 'createdAt':
                return (
                    <span className={styles.nowrap}>
                        {row.createdAt ? new Date(row.createdAt).toLocaleString(toIntlLocale(i18n.language)) : '-'}
                    </span>
                );
            case 'status':
                // A-W9: translated label; an unknown backend value still shows (raw, tonal).
                return (
                    <Badge color={statusColor(row.status)}>
                        {t(statusTranslationKey(row.status), { defaultValue: row.status })}
                    </Badge>
                );
            case 'sessionId':
                return row.sessionId;
            case 'requester':
                return (
                    <span className={styles.wrap}>
                        {row.requesterName || row.requesterUsername || row.requesterConsultantId}
                    </span>
                );
            case 'previous':
                return (
                    <span className={styles.wrap}>
                        {row.previousName || row.previousUsername || row.previousConsultantId || '-'}
                    </span>
                );
            case 'reason':
                // Backend label is English; translate by code, else the label, else the code itself.
                return t(reasonTranslationKey(row.reasonCode), { defaultValue: row.reasonLabel || row.reasonCode });
            case 'auditOutcome':
                return row.auditOutcome ? (
                    <Badge color={auditOutcomeColor(row.auditOutcome)}>
                        {t(auditOutcomeTranslationKey(row.auditOutcome), { defaultValue: row.auditOutcome })}
                    </Badge>
                ) : (
                    '-'
                );
            default:
                return null;
        }
    };

    const rows = data?.data ?? [];
    // SAFETY: CSSProperties has no index signature for custom properties; the one key is a CSS variable.
    const stickyStyle = { '--case-handover-sticky-top': `${stickyTop}px` } as CSSProperties;

    return (
        <div
            ref={containerRef}
            id="case-handover-logs"
            className={styles.list}
            data-testid="case-handover-log"
            data-layout={layout}
            style={stickyStyle}
        >
            {isError && (
                <Notify
                    retry={!isForbidden}
                    jump="case-handover-logs"
                    quietText={errorText}
                    title={t('notify.title.logs')}
                    severity="error"
                >
                    {t(isForbidden ? 'caseHandoverLogs.error.forbidden' : 'error.loading')}
                </Notify>
            )}
            <DataTable
                ariaLabel={t('caseHandoverLogs.title')}
                className={classNames(styles.table, { [logCards.cards]: stacked })}
                stacked={stacked}
                stickyHeader={!stacked}
                header={<DataTableHeader columns={columns} />}
                loading={isLoading}
                skeletonColumns={columns.length}
                isEmpty={!isLoading && rows.length === 0}
                empty={<AdminEmpty description={isError ? errorText : undefined} />}
                footer={
                    <DataTablePagination
                        page={page}
                        pageSize={perPage}
                        total={data?.total ?? 0}
                        pageSizeOptions={PAGE_SIZES}
                        onPageChange={setPage}
                        onPageSizeChange={(nextPageSize) => {
                            setPerPage(nextPageSize);
                            setPage(1);
                        }}
                    />
                }
            >
                {rows.map((row) => (
                    <DataTableRow key={row.requestId}>
                        {columns.map((column) => (
                            <DataTableCell key={column.key}>
                                <span className={logCards.cellLabel}>{column.label}</span>
                                {renderCell(column.key, row)}
                            </DataTableCell>
                        ))}
                    </DataTableRow>
                ))}
            </DataTable>
        </div>
    );
};
