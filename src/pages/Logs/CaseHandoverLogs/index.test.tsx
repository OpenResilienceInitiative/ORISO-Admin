import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { CaseHandoverLogsPage } from './index';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) => {
            const values = Object.entries(options ?? {})
                .filter(([name]) => name !== 'defaultValue')
                .map(([name, value]) => `${name}=${String(value)}`);
            return values.length ? `${key}(${values.join(',')})` : key;
        },
        i18n: { language: 'de' },
    }),
}));

// The pickers load the Träger and Beratungsstellen; this page test is about the wiring, not the pickers.
vi.mock('../LogFilterBar', () => ({ LogFilterBar: () => null }));

const mocks = vi.hoisted(() => ({ calls: [] as Array<Record<string, unknown>> }));

vi.mock('../../../hooks/useCaseHandoverLogsData', () => ({
    useCaseHandoverLogsData: (args: Record<string, unknown>) => {
        mocks.calls.push(args);
        return {
            isLoading: false,
            isError: false,
            error: null,
            refetch: vi.fn(),
            data: {
                total: 1,
                data: [
                    {
                        requestId: 1,
                        sessionId: 42,
                        tenantId: 3,
                        tenantName: 'Caritas Springfield',
                        agencyId: 12,
                        agencyName: 'Suchtberatung Springfield',
                        status: 'WITHDRAWN',
                        auditOutcome: 'ACCESS_REQUEST_WITHDRAWN',
                        reasonCode: 'PLANNED_ABSENCE',
                        reasonLabel: 'Planned absence',
                        explanation: '',
                        clientConsentRequired: false,
                        createdAt: '2026-12-11T13:32:00Z',
                        requesterConsultantId: 'c-1',
                        requesterUsername: 'marge_at_oriso.org',
                        requesterName: null,
                        previousName: 'Ned Flanders',
                    },
                ],
            },
        };
    },
}));

const open = (entry = '/admin/logs/case-handover') =>
    render(
        <MemoryRouter initialEntries={[entry]}>
            <CaseHandoverLogsPage />
        </MemoryRouter>,
    );

describe('CaseHandoverLogsPage', () => {
    beforeEach(() => {
        mocks.calls.length = 0;
    });

    it('loads with the filters of a deep link', () => {
        open('/admin/logs/case-handover?from=2026-12-01&type=GRANTED&page=2');
        // The first request carries the link as it is (the mock then has only one page, see below).
        expect(mocks.calls[0]).toEqual({
            page: 2,
            perPage: 20,
            filters: { from: '2026-12-01', to: '', tenantId: null, agencyId: null, types: ['GRANTED'] },
        });
    });

    it('shows names only: a missing name reads "Unbekannt", never the login; raw audit codes are translated', () => {
        open();
        expect(screen.queryByText(/marge_at_oriso/)).toBeNull();
        expect(screen.getAllByText('logs.values.unknown').length).toBeGreaterThan(0);
        expect(screen.getByText(/caseHandoverLogs\.auditOutcome\.ACCESS_REQUEST_WITHDRAWN/)).toBeInTheDocument();
        expect(screen.getByText('Caritas Springfield')).toBeInTheDocument();
    });

    it('goes back to page 1 when the page size changes', async () => {
        open('/admin/logs/case-handover?page=3');
        await userEvent.selectOptions(screen.getByRole('combobox', { name: /dataTable.pagination.rowsPerPage/ }), '50');
        expect(mocks.calls.at(-1)).toMatchObject({ page: 1, perPage: 50 });
    });

    it('goes back to the last page when a link points past the end', () => {
        open('/admin/logs/case-handover?page=9');
        expect(mocks.calls.at(-1)).toMatchObject({ page: 1 });
    });
});
