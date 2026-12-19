import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CheckIcon from '@mui/icons-material/Check';
import { describe, expect, it, vi } from 'vite-plus/test';
import { FETCH_ERRORS } from '../../../api/fetchData';
import type { LogRow } from './logRows';
import { LogTable, logErrorKind, type LogTableProps } from './LogTable';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, options?: { count?: number }) => (options?.count != null ? `${key}:${options.count}` : key),
        i18n: { language: 'de' },
    }),
}));

const ROW: LogRow = {
    id: '1',
    time: '2026-12-11T13:32:00Z',
    tenant: 'Caritas Springfield',
    agency: 'Suchtberatung Springfield',
    actor: 'Marge Simpson',
    subject: 'Fall 5012',
    badge: { tone: 'active', label: 'Gewährt', Icon: CheckIcon },
    change: 'Ned Flanders → Marge Simpson',
    detail: 'Geplante Abwesenheit · Zugriff gewährt',
};

const renderTable = (props: Partial<LogTableProps> = {}) => {
    const handlers = {
        onRetry: vi.fn(),
        onResetFilters: vi.fn(),
        onPageChange: vi.fn(),
        onPageSizeChange: vi.fn(),
    };
    render(
        <LogTable
            ariaLabel="Fallübergaben"
            rows={[ROW]}
            total={1}
            loading={false}
            error={null}
            hasFilters={false}
            page={1}
            perPage={20}
            {...handlers}
            {...props}
        />,
    );
    return handlers;
};

describe('LogTable', () => {
    it('shows the six common columns in one semantic table', () => {
        renderTable();
        const table = screen.getByRole('table', { name: 'Fallübergaben' });
        expect(
            within(table)
                .getAllByRole('columnheader')
                .map((cell) => cell.textContent),
        ).toEqual([
            'logs.columns.time',
            'logs.columns.traeger',
            'logs.columns.agency',
            'logs.columns.actor',
            'logs.columns.subject',
            'logs.columns.change',
        ]);
        const cells = within(table).getAllByRole('cell');
        expect(cells[3]).toHaveTextContent('Marge Simpson');
        expect(cells[5]).toHaveTextContent('Gewährt');
        expect(cells[5]).toHaveTextContent('Ned Flanders → Marge Simpson');
        expect(screen.getByRole('status')).toHaveTextContent('logs.count:1');
    });

    // The Konfiguration tab names the place columns after what a global setting is (ORISO-Admin#1368).
    it('takes other names for single columns and keeps the rest', () => {
        renderTable({ columnLabels: { traeger: 'Bereich', agency: 'Einstellung', subject: 'Gilt für' } });
        expect(
            within(screen.getByRole('table'))
                .getAllByRole('columnheader')
                .map((cell) => cell.textContent),
        ).toEqual([
            'logs.columns.time',
            'Bereich',
            'Einstellung',
            'logs.columns.actor',
            'Gilt für',
            'logs.columns.change',
        ]);
    });

    it('offers "Filter zurücksetzen" on an empty, filtered result', async () => {
        const { onResetFilters } = renderTable({ rows: [], total: 0, hasFilters: true, hasPeriod: true });
        expect(screen.getByText('logs.empty.title')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'logs.empty.reset' }));
        expect(onResetFilters).toHaveBeenCalledTimes(1);
    });

    it('speaks of "the chosen period" only when a period is set', () => {
        renderTable({ rows: [], total: 0, hasFilters: true });
        expect(screen.getByText('logs.empty.titleAny')).toBeInTheDocument();
        expect(screen.queryByText('logs.empty.title')).toBeNull();
    });

    it('says a refused filter (400) apart from a failure, and offers the reset', async () => {
        const { onResetFilters } = renderTable({ error: 'refused' });
        expect(screen.getByRole('alert')).toHaveTextContent('logs.refused.title');
        await userEvent.click(screen.getByRole('button', { name: 'logs.empty.reset' }));
        expect(onResetFilters).toHaveBeenCalledTimes(1);
    });

    it('says an expired session (401) apart from a failure, without retry', () => {
        renderTable({ error: 'session' });
        expect(screen.getByRole('alert')).toHaveTextContent('logs.session.title');
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('offers a retry when loading failed', async () => {
        const { onRetry } = renderTable({ error: 'failed' });
        expect(screen.getByRole('alert')).toHaveTextContent('logs.error.title');
        await userEvent.click(screen.getByRole('button', { name: 'logs.error.retry' }));
        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it('says "Keine Berechtigung" on a 403, without a retry', () => {
        renderTable({ error: 'forbidden' });
        expect(screen.getByRole('alert')).toHaveTextContent('logs.denied.title');
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.queryByRole('table')).toBeNull();
    });
});

describe('logErrorKind', () => {
    it('tells a missing permission apart from any other failure', () => {
        expect(logErrorKind(false, null)).toBeNull();
        expect(logErrorKind(true, new Error(FETCH_ERRORS.FORBIDDEN))).toBe('forbidden');
        expect(logErrorKind(true, new Error(FETCH_ERRORS.CATCH_ALL))).toBe('failed');
        expect(logErrorKind(true, new Error(FETCH_ERRORS.BAD_REQUEST))).toBe('refused');
        expect(logErrorKind(true, new Error(FETCH_ERRORS.UNAUTHORIZED))).toBe('session');
        expect(logErrorKind(true, null)).toBe('failed');
    });
});
