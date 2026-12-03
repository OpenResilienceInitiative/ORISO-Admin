import { Tag } from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColumnType } from 'antd/lib/table';
import { ListingTable } from '../../../components/ListingTable';
import { useCaseHandoverLogsData } from '../../../hooks/useCaseHandoverLogsData';
import { CaseHandoverLogEntry } from '../../../types/caseHandoverLogs';
import { reasonTranslationKey } from '../../../components/Tenants/AppSettings/PermissionsSettings/CaseHandoverCard/caseHandoverCardUtils';
import { Notify } from '../../../components/Notify';
import {
    auditOutcomeColor,
    auditOutcomeTranslationKey,
    statusColor,
    statusTranslationKey,
} from './caseHandoverLogLabels';

/** Results only: the audit trail of case-handover requests (who, when, reason,
 *  outcome — 2026-07-04 decision, see ORISO-UserService/CONTEXT.md). The reason
 *  policies are configured under Einstellungen → Berechtigungen. */
export const CaseHandoverLogsPage = () => {
    const { t } = useTranslation();
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(20);
    const { data, isLoading, isError: isLogsError } = useCaseHandoverLogsData({ page, perPage });

    const columns: ColumnType<CaseHandoverLogEntry>[] = useMemo(
        () => [
            {
                title: t('caseHandoverLogs.table.createdAt'),
                dataIndex: 'createdAt',
                key: 'createdAt',
                width: 180,
                render: (value: string) => (value ? new Date(value).toLocaleString() : '-'),
            },
            {
                title: t('caseHandoverLogs.table.status'),
                dataIndex: 'status',
                key: 'status',
                // Room for the longest translated label ("Waiting for the advice seeker").
                width: 260,
                // A-W9: translated label; an unknown backend value still shows (raw, grey).
                render: (value: string) => (
                    <Tag color={statusColor(value)}>{t(statusTranslationKey(value), { defaultValue: value })}</Tag>
                ),
            },
            {
                title: t('caseHandoverLogs.table.sessionId'),
                dataIndex: 'sessionId',
                key: 'sessionId',
                width: 110,
            },
            {
                title: t('caseHandoverLogs.table.requester'),
                key: 'requester',
                width: 220,
                render: (_: any, row) => row.requesterName || row.requesterUsername || row.requesterConsultantId,
            },
            {
                title: t('caseHandoverLogs.table.previous'),
                key: 'previous',
                width: 220,
                render: (_: any, row) => row.previousName || row.previousUsername || row.previousConsultantId || '-',
            },
            {
                title: t('caseHandoverLogs.table.reason'),
                dataIndex: 'reasonLabel',
                key: 'reasonLabel',
                width: 240,
                // Backend label is English; translate by code, else the label, else the code itself.
                render: (label: string, row) =>
                    t(reasonTranslationKey(row.reasonCode), { defaultValue: label || row.reasonCode }),
            },
            {
                title: t('caseHandoverLogs.table.auditOutcome'),
                dataIndex: 'auditOutcome',
                key: 'auditOutcome',
                // Without an explicit width, Ant Table squeezes this last column into the
                // leftover scroll budget (~50px) so "Audit outcome" / values wrap badly.
                width: 280,
                ellipsis: true,
                render: (value: string | null) =>
                    value ? (
                        <Tag color={auditOutcomeColor(value)}>
                            {t(auditOutcomeTranslationKey(value), { defaultValue: value })}
                        </Tag>
                    ) : (
                        '-'
                    ),
            },
        ],
        [t],
    );

    return (
        <div id="case-handover-logs">
            {isLogsError && (
                <Notify
                    retry
                    jump="case-handover-logs"
                    quietText={t('notify.tile.notLoaded')}
                    title={t('notify.title.logs')}
                    severity="error"
                >
                    {t('error.loading')}
                </Notify>
            )}
            <ListingTable<CaseHandoverLogEntry>
                rowKey={(row) => `${row.requestId}`}
                loading={isLoading}
                columns={columns}
                dataSource={data?.data ?? []}
                scroll={{ x: 1580 }}
                pagination={{
                    current: page,
                    pageSize: perPage,
                    total: data?.total ?? 0,
                    showSizeChanger: true,
                    onChange: (nextPage, nextPageSize) => {
                        setPage(nextPage);
                        if (nextPageSize && nextPageSize !== perPage) {
                            setPerPage(nextPageSize);
                            setPage(1);
                        }
                    },
                }}
            />
        </div>
    );
};
