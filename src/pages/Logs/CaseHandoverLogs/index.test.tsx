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
const t = (key: string, fallback?: string | { defaultValue?: string }) =>
    TRANSLATIONS[key] ?? ((typeof fallback === 'string' ? fallback : fallback?.defaultValue) || key);

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t, i18n: { language: 'de' } }),
}));

vi.mock('../../../components/Page', () => {
    const Page = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
    Page.Title = ({ subTitle }: { subTitle?: React.ReactNode }) => <div>{subTitle}</div>;
    return { Page };
});

vi.mock('../../../components/Notify', () => ({
    Notify: ({ children }: { children: React.ReactNode }) => <div role="alert">{children}</div>,
}));

const mocks = vi.hoisted(() => ({
    logsState: { isError: false, error: null as unknown, total: 4 },
    calls: [] as Array<{ page: number; perPage: number }>,
}));

vi.mock('../../../hooks/useCaseHandoverLogsData', () => ({
    useCaseHandoverLogsData: (args: { page: number; perPage: number }) => {
        mocks.calls.push(args);
        return {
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
                total: mocks.logsState.total,
                page: 1,
                perPage: 20,
            },
            isLoading: false,
            isError: mocks.logsState.isError,
            error: mocks.logsState.error,
        };
    },
}));

/** The row of request 1, whose reason uses the retired code COUNSELLOR_IS_ILL. */
const retiredReasonRow = () => screen.getByText('Requesting Counsellor').closest<HTMLElement>('tr')!;

describe('CaseHandoverLogsPage', () => {
    beforeEach(() => {
        mocks.logsState.isError = false;
        mocks.logsState.error = null;
        mocks.logsState.total = 4;
        mocks.calls.length = 0;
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

        const columnTitles = screen
            .getAllByRole('columnheader')
            .map((cell) => cell.textContent)
            .join('|');
        expect(columnTitles).not.toContain('caseHandoverLogs.table.explanation');
        expect(columnTitles).not.toContain('caseHandoverLogs.table.consent');
        expect(screen.queryByText('caseHandoverLogs.policy.title')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'caseHandoverLogs.policy.save' })).not.toBeInTheDocument();
        expect(screen.queryByText('should no longer be shown')).not.toBeInTheDocument();
    });

    it('renders one semantic table: the header row and the rows share a single <table> (no split antd header)', () => {
        const { container } = render(<CaseHandoverLogsPage />);

        const tables = screen.getAllByRole('table');
        expect(tables).toHaveLength(1);
        const [table] = tables;
        expect(
            within(table)
                .getAllByRole('columnheader')
                .map((cell) => cell.textContent),
        ).toEqual([
            'caseHandoverLogs.table.createdAt',
            'caseHandoverLogs.table.status',
            'caseHandoverLogs.table.sessionId',
            'caseHandoverLogs.table.requester',
            'caseHandoverLogs.table.previous',
            'caseHandoverLogs.table.reason',
            'caseHandoverLogs.table.auditOutcome',
        ]);
        expect(within(table).getByText('Requesting Counsellor')).toBeInTheDocument();
        // The antd table split its header into a second scroll container that drew a frame over the rows.
        expect(container.querySelector('.ant-table, .ant-table-header, .ant-table-body')).toBeNull();
    });

    it('shows status and outcome in the shared tonal badge: granted, waiting and ended', () => {
        render(<CaseHandoverLogsPage />);

        const badge = (row: string, label: string) =>
            within(screen.getByText(row).closest('tr')!).getAllByText(label)[0].closest('[data-tone]');
        expect(badge('Fourth Requester', 'Access granted')).toHaveAttribute('data-tone', 'active');
        expect(badge('Second Requester', 'Waiting for the advice seeker')).toHaveAttribute('data-tone', 'pending');
        expect(badge('Third Requester', 'Declined by the colleague')).toHaveAttribute('data-tone', 'ended');
    });

    it('tells a missing permission apart from a failed request: no retry, a forbidden text', () => {
        mocks.logsState.isError = true;
        mocks.logsState.error = new Error('FORBIDDEN');
        render(<CaseHandoverLogsPage />);

        expect(screen.getAllByText('caseHandoverLogs.error.forbidden').length).toBeGreaterThan(0);
        expect(screen.queryByText('error.loading')).not.toBeInTheDocument();
    });

    it('renders the error Alert when the logs fail to load', () => {
        mocks.logsState.isError = true;
        render(<CaseHandoverLogsPage />);

        expect(screen.getByText('error.loading')).toBeInTheDocument();
    });

    it('resets the page to 1 when the page size changes', async () => {
        const user = userEvent.setup();
        mocks.logsState.total = 120;
        render(<CaseHandoverLogsPage />);
        expect(mocks.calls.at(-1)).toEqual({ page: 1, perPage: 20 });

        await user.click(screen.getAllByRole('button', { name: 'Nächste Seite' })[0]);
        expect(mocks.calls.at(-1)).toEqual({ page: 2, perPage: 20 });

        // Audits page through hundreds of requests: 50 and 100 per page stay available.
        const pageSize = screen.getAllByLabelText('Zeilen pro Seite')[0];
        expect(
            within(pageSize)
                .getAllByRole('option')
                .map((option) => option.textContent),
        ).toEqual(['10', '20', '50', '100']);
        await user.selectOptions(pageSize, '100');
        expect(mocks.calls.at(-1)).toEqual({ page: 1, perPage: 100 });
    });
});
