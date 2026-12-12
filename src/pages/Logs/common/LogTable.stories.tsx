import type { Meta, StoryObj } from '@storybook/react-vite';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { expect, fn, waitFor } from 'storybook/test';
import type { LogRow } from './logRows';
import { LogTable, LOG_TABLE_BANDS } from './LogTable';
import { desktop, expectTableLayout, inContainer, phone } from '../../../utils/storybook/logStoryFixtures';

const ROWS: LogRow[] = [
    {
        id: '1',
        time: '2026-12-11T13:32:00Z',
        tenant: 'Caritas Springfield',
        agency: 'Suchtberatung Springfield',
        actor: 'Marge Simpson',
        subject: 'Fall 5012',
        badge: { tone: 'active', label: 'Gewährt', Icon: CheckIcon },
        change: 'Ned Flanders → Marge Simpson',
        detail: 'Geplante Abwesenheit · Zugriff gewährt',
    },
    {
        id: '2',
        time: '2026-12-10T15:48:00Z',
        tenant: 'Caritas Springfield',
        agency: 'Schwangerschaftsberatung Springfield',
        actor: 'Edna Krabappel',
        subject: 'Fall 4711',
        badge: { tone: 'pending', label: 'Gewechselt', Icon: SwapHorizIcon },
        change: 'Helen Lovejoy → Edna Krabappel',
    },
    {
        id: '3',
        time: '2026-12-09T10:20:00Z',
        tenant: 'Diakonie Shelbyville',
        agency: 'Erziehungsberatung Shelbyville',
        actor: 'Unbekannt',
        subject: 'Fall 4802',
        badge: { tone: 'ended', label: 'Zurückgezogen', Icon: CloseIcon },
        change: 'Otto Mann → Lisa Simpson',
        detail: 'Anfrage zurückgezogen',
    },
    {
        id: '4',
        time: '2026-12-08T02:00:00Z',
        tenant: 'Caritas Springfield',
        agency: '–',
        actor: 'System',
        subject: 'Moe Szyslak',
        badge: { tone: 'active', label: 'Hinzugefügt', Icon: AddIcon },
        change: 'Supervision durch Edna Krabappel',
    },
];

/** Longest realistic content: long names, long place names and a long type phrase wrap inside the cells. */
const LONG_ROWS: LogRow[] = Array.from({ length: 12 }, (_, index) => ({
    ...ROWS[index % ROWS.length],
    id: `long-${index}`,
    tenant: 'Caritas-Verband für die Erzdiözese Springfield-Shelbyville e. V.',
    agency: 'Psychologische Beratungsstelle für Ehe-, Familien- und Lebensfragen Springfield-Nord',
    actor: 'Maria-Theresia von Hohenzollern-Sigmaringen',
    subject: index % 2 ? 'Hans-Joachim Oberhauser-Lindenberg' : 'Fall 123456',
    badge: { tone: 'pending', label: 'Gewährt, Widerspruch noch möglich', Icon: SwapHorizIcon },
    change: 'Hans-Joachim Oberhauser-Lindenberg → Maria-Theresia von Hohenzollern-Sigmaringen',
    detail: 'Ungeplant verhindert · Zugriff gewährt, Widerspruch noch möglich',
}));

/**
 * The one table of every log tab (ORISO-Admin#1368): Zeit · Träger · Beratungsstelle · Wer · Betroffen ·
 * Änderung on the DataTable, cards below the measured width, and the four states.
 */
const meta = {
    component: LogTable,
    parameters: { layout: 'padded' },
    args: {
        ariaLabel: 'Fallübergaben',
        rows: ROWS,
        total: ROWS.length,
        loading: false,
        error: null,
        hasFilters: false,
        page: 1,
        perPage: 20,
        onRetry: fn(),
        onResetFilters: fn(),
        onPageChange: fn(),
        onPageSizeChange: fn(),
    },
} satisfies Meta<typeof LogTable>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Four entries of different types: badge, then one line old → new, then the quieter detail. */
export const Filled: Story = {
    globals: desktop,
    play: async ({ canvas }) => {
        await waitFor(() => expect(canvas.getByRole('table', { name: 'Fallübergaben' })).toBeVisible());
        await waitFor(() => expect(canvas.getByRole('columnheader', { name: 'Änderung' })).toBeVisible());
        await waitFor(() => expect(canvas.getByText('4 Einträge')).toBeVisible());
    },
};

/** Loading: skeleton rows, the table reports busy, the count line says it is loading. */
export const Loading: Story = {
    args: { rows: [], total: 0, loading: true },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('table')).toHaveAttribute('aria-busy', 'true');
        await waitFor(() => expect(canvas.getByText('Protokoll wird geladen …')).toBeVisible());
    },
};

/** Nothing in the chosen period, filters set: the empty state offers to reset them. */
export const EmptyWithFilters: Story = {
    args: { rows: [], total: 0, hasFilters: true, hasPeriod: true },
    play: async ({ canvas, args, userEvent }) => {
        await waitFor(() => expect(canvas.getByText('Keine Einträge im gewählten Zeitraum')).toBeVisible());
        await userEvent.click(canvas.getByRole('button', { name: 'Filter zurücksetzen' }));
        await expect(args.onResetFilters).toHaveBeenCalledTimes(1);
    },
};

/** Nothing recorded and no filter set: no reset to offer. */
export const Empty: Story = {
    args: { rows: [], total: 0 },
    play: async ({ canvas }) => {
        await waitFor(() => expect(canvas.getByText('Keine Einträge')).toBeVisible());
        await expect(canvas.queryByRole('button', { name: 'Filter zurücksetzen' })).toBeNull();
    },
};

/** The request failed: said in place, with "Erneut versuchen"; the filters stay. */
export const ErrorState: Story = {
    name: 'Error',
    args: { rows: [], total: 0, error: 'failed' },
    play: async ({ canvas, args, userEvent }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent('Das Protokoll konnte nicht geladen werden');
        await userEvent.click(canvas.getByRole('button', { name: 'Erneut versuchen' }));
        await expect(args.onRetry).toHaveBeenCalledTimes(1);
    },
};

/** 400: the server refused a filter; said as such, with the reset instead of a retry. */
export const Refused: Story = {
    args: { rows: [], total: 0, error: 'refused' },
    play: async ({ canvas, args, userEvent }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent('Dieser Filter wird nicht unterstützt');
        await userEvent.click(canvas.getByRole('button', { name: 'Filter zurücksetzen' }));
        await expect(args.onResetFilters).toHaveBeenCalledTimes(1);
    },
};

/** 401 after the token refresh failed: the session expired; no retry (the app signs out). */
export const SessionExpired: Story = {
    args: { rows: [], total: 0, error: 'session' },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent('Ihre Sitzung ist abgelaufen');
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};

/** 403: "Keine Berechtigung", and no retry — asking again does not grant a permission. */
export const Forbidden: Story = {
    args: { rows: [], total: 0, error: 'forbidden' },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent('Keine Berechtigung');
        await expect(canvas.queryByRole('button')).toBeNull();
    },
};

/** Wide reference: the longest content in a roomy container stays a table. */
export const LongContent: Story = {
    globals: desktop,
    args: { rows: LONG_ROWS, total: 45 },
    decorators: [inContainer(1440)],
    play: async ({ canvasElement }) => {
        await expectTableLayout(canvasElement, 'wide');
    },
};

/** Exactly at the threshold the six columns still fit in German with the longest content. */
export const AtTableThreshold: Story = {
    globals: desktop,
    args: { rows: LONG_ROWS, total: 45 },
    decorators: [inContainer(LOG_TABLE_BANDS.phoneBelow)],
    play: async ({ canvasElement }) => {
        await expectTableLayout(canvasElement, 'wide');
    },
};

/** One pixel below it every entry becomes a card instead of a cramped table. */
export const JustBelowTableThreshold: Story = {
    globals: desktop,
    args: { rows: LONG_ROWS, total: 45 },
    decorators: [inContainer(LOG_TABLE_BANDS.phoneBelow - 1)],
    play: async ({ canvasElement }) => {
        await expectTableLayout(canvasElement, 'phone');
    },
};

/** Phone 390: cards, each value names its column, the pager's "next" is reachable by keyboard. */
export const PhoneCards: Story = {
    globals: phone,
    args: { rows: LONG_ROWS, total: 45 },
    decorators: [inContainer(390)],
    play: async ({ canvas, canvasElement, userEvent }) => {
        await expectTableLayout(canvasElement, 'phone');
        const next = canvas.getByRole('button', { name: /nächste seite/i });
        let reached = false;
        for (let step = 0; step < 40 && !reached; step += 1) {
            // eslint-disable-next-line no-await-in-loop
            await userEvent.tab();
            reached = canvasElement.ownerDocument.activeElement === next;
        }
        await expect(reached).toBe(true);
    },
};
