import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CaseHandoverLogsPage } from './index';

const TRANSLATIONS: Record<string, string> = {
    'tenants.permissions.card.caseHandover.reason.UNPLANNED_ABSENCE': 'Ungeplant verhindert',
    'caseHandoverLogs.status.GRANTED': 'Granted',
    'caseHandoverLogs.status.PENDING_CLIENT_CONSENT': 'Waiting for the advice seeker',
    'caseHandoverLogs.status.RECIPIENT_DECLINED': 'Declined by the colleague',
    'caseHandoverLogs.auditOutcome.ACCESS_GRANTED': 'Access granted',
    'caseHandoverLogs.auditOutcome.PENDING_CLIENT_CONSENT': 'Waiting for the advice seeker',
    'caseHandoverLogs.auditOutcome.RECIPIENT_DECLINED': 'Declined by the colleague',
};
// Like i18next (returnEmptyString: false): an empty defaultValue falls through to the key.
const t = (key: string, options?: { defaultValue?: string }) => TRANSLATIONS[key] ?? (options?.defaultValue || key);

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t }),
}));

vi.mock('../../../components/Page', () => {
    const Page = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
    Page.Title = ({ subTitle }: { subTitle?: React.ReactNode }) => <div>{subTitle}</div>;
    return { Page };
});

vi.mock('../../../components/ListingTable', () => ({
    ListingTable: ({ columns = [], dataSource = [], pagination, scroll }: any) => (
        <div data-testid="listing-table">
            <div data-testid="columns">{columns.map((column: any) => String(column.title)).join('|')}</div>
            <div data-testid="column-meta">
                {JSON.stringify(
                    columns.map((column: any) => ({
                        key: column.key,
                        width: column.width,
                        ellipsis: column.ellipsis,
                    })),
                )}
            </div>
            <div data-testid="scroll-x">{scroll?.x ?? ''}</div>
            {dataSource.map((row: any, rowIndex: number) => (
                <div key={row.requestId ?? rowIndex} data-testid="log-row">
                    {columns.map((column: any, columnIndex: number) => {
                        const value = column.dataIndex ? row[column.dataIndex] : undefined;
                        const cell = column.render ? column.render(value, row, rowIndex) : value;
                        return <div key={column.key ?? column.dataIndex ?? columnIndex}>{cell}</div>;
                    })}
                </div>
            ))}
            {pagination && (
                <div data-testid="pagination">
                    <span data-testid="pagination-current">{pagination.current}</span>
                    <span data-testid="pagination-pageSize">{pagination.pageSize}</span>
                    <button type="button" onClick={() => pagination.onChange(3, pagination.pageSize)}>
                        go-to-page-3
                    </button>
                    <button type="button" onClick={() => pagination.onChange(3, pagination.pageSize + 10)}>
                        change-page-size
                    </button>
                </div>
            )}
        </div>
    ),
}));

const mocks = vi.hoisted(() => ({
    logsState: { isError: false },
}));

vi.mock('../../../hooks/useCaseHandoverLogsData', () => ({
    useCaseHandoverLogsData: () => ({
        data: {
            data: [
                {
                    requestId: 1,
                    sessionId: 42,
                    status: 'GRANTED',
                    auditOutcome: 'GRANTED_WITHOUT_CONSENT',
                    reasonCode: 'COUNSELLOR_IS_ILL',
                    reasonLabel: 'Counsellor is ill',
                    explanation: 'should no longer be shown',
                    clientConsentRequired: true,
                    createdAt: '2026-07-01T10:00:00Z',
                    requesterName: 'Requesting Counsellor',
                    previousName: 'Previous Counsellor',
                },
                {
                    requestId: 2,
                    sessionId: 43,
                    status: 'PENDING_CLIENT_CONSENT',
                    auditOutcome: 'PENDING_CLIENT_CONSENT',
                    reasonCode: 'TENANT_CUSTOM_REASON',
                    reasonLabel: 'Custom backend label',
                    explanation: '',
                    clientConsentRequired: false,
                    createdAt: '2026-07-02T10:00:00Z',
                    requesterName: 'Second Requester',
                    previousName: 'Second Previous',
                },
                {
                    requestId: 3,
                    sessionId: 44,
                    status: 'RECIPIENT_DECLINED',
                    auditOutcome: 'RECIPIENT_DECLINED',
                    reasonCode: 'TENANT_EMPTY_LABEL',
                    reasonLabel: '',
                    explanation: '',
                    clientConsentRequired: false,
                    createdAt: '2026-07-03T10:00:00Z',
                    requesterName: 'Third Requester',
                    previousName: 'Third Previous',
                },
                {
                    requestId: 4,
                    sessionId: 45,
                    status: 'GRANTED',
                    auditOutcome: 'ACCESS_GRANTED',
                    reasonCode: 'UNPLANNED_ABSENCE',
                    reasonLabel: 'Unplanned absence',
                    explanation: '',
                    clientConsentRequired: false,
                    createdAt: '2026-07-04T10:00:00Z',
                    requesterName: 'Fourth Requester',
                    previousName: 'Fourth Previous',
                },
            ],
            total: 4,
            page: 1,
            perPage: 20,
        },
        isLoading: false,
        isError: mocks.logsState.isError,
    }),
}));

/** The row of request 1, whose reason uses the retired code COUNSELLOR_IS_ILL. */
const retiredReasonRow = () =>
    screen.getByText('Requesting Counsellor').closest<HTMLElement>('[data-testid="log-row"]')!;

describe('CaseHandoverLogsPage', () => {
    beforeEach(() => {
        mocks.logsState.isError = false;
    });

    it('renders the audit log entries (who, when, reason, outcome)', () => {
        render(<CaseHandoverLogsPage />);

        expect(within(retiredReasonRow()).getByText('Ungeplant verhindert')).toBeInTheDocument();
        expect(screen.getByText('Requesting Counsellor')).toBeInTheDocument();
        expect(screen.getByText('Previous Counsellor')).toBeInTheDocument();
        expect(screen.getByText('GRANTED_WITHOUT_CONSENT')).toBeInTheDocument();
    });

    it('shows status and audit outcome as translated labels, not raw enum values (A-W9)', () => {
        render(<CaseHandoverLogsPage />);

        expect(screen.getAllByText('Granted').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Waiting for the advice seeker')).toHaveLength(2);
        expect(screen.getAllByText('Declined by the colleague')).toHaveLength(2);
        expect(screen.getByText('Access granted')).toBeInTheDocument();
        expect(screen.queryByText('PENDING_CLIENT_CONSENT')).not.toBeInTheDocument();
        expect(screen.queryByText('RECIPIENT_DECLINED')).not.toBeInTheDocument();
        expect(screen.queryByText('ACCESS_GRANTED')).not.toBeInTheDocument();
    });

    it('falls back to the raw value for an outcome without a label', () => {
        render(<CaseHandoverLogsPage />);

        expect(screen.getByText('GRANTED_WITHOUT_CONSENT')).toBeInTheDocument();
    });

    it('translates the reason from its code (retired codes via their neutral successor)', () => {
        render(<CaseHandoverLogsPage />);

        // Request 1 carries the retired COUNSELLOR_IS_ILL code; request 4 renders the same
        // label from its own code, so the check is scoped to request 1's row.
        const row = retiredReasonRow();
        expect(within(row).getByText('Ungeplant verhindert')).toBeInTheDocument();
        expect(within(row).queryByText('Counsellor is ill')).not.toBeInTheDocument();
        expect(within(row).queryByText('-')).not.toBeInTheDocument();
    });

    it('falls back to the backend label for a code without translation', () => {
        render(<CaseHandoverLogsPage />);

        expect(screen.getByText('Custom backend label')).toBeInTheDocument();
    });

    it('shows the code when a custom reason has an empty backend label', () => {
        render(<CaseHandoverLogsPage />);

        expect(screen.getByText('TENANT_EMPTY_LABEL')).toBeInTheDocument();
        expect(
            screen.queryByText('tenants.permissions.card.caseHandover.reason.TENANT_EMPTY_LABEL'),
        ).not.toBeInTheDocument();
    });

    it('is results-only: no policy editing and no free-text explanation column', () => {
        render(<CaseHandoverLogsPage />);

        const columnTitles = screen.getByTestId('columns').textContent ?? '';
        expect(columnTitles).not.toContain('caseHandoverLogs.table.explanation');
        expect(columnTitles).not.toContain('caseHandoverLogs.table.consent');
        expect(screen.queryByText('caseHandoverLogs.policy.title')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'caseHandoverLogs.policy.save' })).not.toBeInTheDocument();
        expect(screen.queryByText('should no longer be shown')).not.toBeInTheDocument();
    });

    it('gives Audit outcome a fixed width so the header and values do not squeeze-wrap', () => {
        render(<CaseHandoverLogsPage />);

        const meta = JSON.parse(screen.getByTestId('column-meta').textContent ?? '[]') as Array<{
            key: string;
            width?: number;
            ellipsis?: boolean;
        }>;
        const auditOutcome = meta.find((column) => column.key === 'auditOutcome');

        expect(auditOutcome?.width).toBeGreaterThanOrEqual(240);
        expect(auditOutcome?.ellipsis).toBe(true);
        expect(Number(screen.getByTestId('scroll-x').textContent)).toBeGreaterThanOrEqual(1430);
    });

    it('renders the error Alert when the logs fail to load', () => {
        mocks.logsState.isError = true;
        render(<CaseHandoverLogsPage />);

        expect(screen.getByText('error.loading')).toBeInTheDocument();
    });

    it('resets the page to 1 when the page size changes', async () => {
        const user = userEvent.setup();
        render(<CaseHandoverLogsPage />);

        await user.click(screen.getByRole('button', { name: 'go-to-page-3' }));
        expect(screen.getByTestId('pagination-current')).toHaveTextContent('3');

        await user.click(screen.getByRole('button', { name: 'change-page-size' }));
        expect(screen.getByTestId('pagination-current')).toHaveTextContent('1');
        expect(screen.getByTestId('pagination-pageSize')).toHaveTextContent('30');
    });
});
