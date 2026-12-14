import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse, delay } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import type { CaseHandoverLogEntry } from '../../../types/caseHandoverLogs';
import { Page } from '../../../components/Page';
import { CASE_HANDOVER_LIST_BANDS } from './caseHandoverListBands';
import { CaseHandoverLogsPage } from './index';

// GET .../service/users/case-handover/logs — `*` matches any configured origin.
const ENDPOINT = '*/service/users/case-handover/logs';

const ENTRIES: CaseHandoverLogEntry[] = [
    {
        requestId: 1,
        sessionId: 5012,
        status: 'GRANTED',
        auditOutcome: 'ACCESS_GRANTED',
        reasonCode: 'PLANNED_ABSENCE',
        reasonLabel: 'Planned absence',
        explanation: 'Geplante Abwesenheit',
        clientConsentRequired: false,
        createdAt: '2026-06-01T09:12:00.000Z',
        requesterConsultantId: 'c-1',
        requesterName: 'Anna Muster',
        previousName: 'Ben Beispiel',
    },
    {
        requestId: 2,
        sessionId: 5019,
        status: 'PENDING_CLIENT_CONSENT',
        auditOutcome: 'PENDING_CLIENT_CONSENT',
        reasonCode: 'UNPLANNED_ABSENCE',
        reasonLabel: 'Unplanned absence',
        explanation: 'Kurzfristiger Ausfall',
        clientConsentRequired: true,
        createdAt: '2026-06-02T14:40:00.000Z',
        requesterConsultantId: 'c-2',
        requesterUsername: 'clara',
        previousUsername: 'daniel',
    },
    {
        requestId: 3,
        sessionId: 5024,
        status: 'RECIPIENT_DECLINED',
        auditOutcome: 'RECIPIENT_DECLINED',
        reasonCode: 'ASSIGNMENT_ENDED',
        reasonLabel: 'Assignment ended',
        explanation: 'Nicht genehmigt',
        clientConsentRequired: false,
        createdAt: '2026-06-03T08:05:00.000Z',
        requesterConsultantId: 'c-3',
        requesterName: 'Erik Endres',
        previousName: null,
    },
];

const logsResponse = (entries: CaseHandoverLogEntry[]) =>
    HttpResponse.json({ data: entries, total: entries.length, page: 1, perPage: 20 });

/** Pages like the backend: `page` and `perPage` from the query, the total of all entries. */
const pagedResponse =
    (entries: CaseHandoverLogEntry[]) =>
    ({ request }: { request: Request }) => {
        const query = new URL(request.url).searchParams;
        const page = Number(query.get('page') ?? 1);
        const perPage = Number(query.get('perPage') ?? 20);
        return HttpResponse.json({
            data: entries.slice((page - 1) * perPage, page * perPage),
            total: entries.length,
            page,
            perPage,
        });
    };

const meta = {
    title: 'Organisms/Pages/Logs/CaseHandoverLogs',
    component: CaseHandoverLogsPage,
    parameters: { layout: 'fullscreen' },
    // Fresh React Query cache per story so the loading story is not served a sibling's cached data.
    decorators: [
        (Story) => (
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <Story />
            </QueryClientProvider>
        ),
    ],
} satisfies Meta<typeof CaseHandoverLogsPage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Populated audit trail of case-handover requests. */
export const Filled: Story = {
    parameters: { msw: { handlers: [http.get(ENDPOINT, () => logsResponse(ENTRIES))] } },
};

/** No handover requests recorded yet — the table shows its empty state. */
export const Empty: Story = {
    parameters: { msw: { handlers: [http.get(ENDPOINT, () => logsResponse([]))] } },
};

/** Request in flight — the table shows skeleton rows. */
export const Loading: Story = {
    parameters: {
        msw: {
            handlers: [
                http.get(ENDPOINT, async () => {
                    await delay('infinite');
                    return logsResponse([]);
                }),
            ],
        },
    },
};

/** Backend failure (500) — the page surfaces the error alert above the table. */
export const Error: Story = {
    parameters: { msw: { handlers: [http.get(ENDPOINT, () => new HttpResponse(null, { status: 500 }))] } },
};

const MANY_ENTRIES: CaseHandoverLogEntry[] = Array.from({ length: 45 }, (_, index) => ({
    ...ENTRIES[index % ENTRIES.length],
    requestId: 100 + index,
    sessionId: 6000 + index,
}));

/** Longest realistic content: long display names and an unbroken username wrap inside their cells. */
const LONG_ENTRIES: CaseHandoverLogEntry[] = MANY_ENTRIES.slice(0, 20).map((entry, index) => ({
    ...entry,
    requesterName: index % 2 ? 'Maria-Theresia von Hohenzollern-Sigmaringen' : null,
    requesterUsername: 'maximilian.mustermann-schmidt_at_beratung-sued.example.org',
    previousName: 'Hans-Joachim Oberhauser-Lindenberg',
}));

const many = { msw: { handlers: [http.get(ENDPOINT, pagedResponse(MANY_ENTRIES))] } };

/**
 * One full page of 20 requests. The header row and the rows are one semantic table, and the header row
 * sticks to the page scroll: it stays on top while the rows pass under it, with no second header box that
 * could slide over them (the former antd split header did, with a dark frame).
 */
export const ManyRows: Story = {
    parameters: many,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await canvas.findByText('6019');
        await expect(canvas.queryByText('6020')).toBeNull();
        const tables = canvas.getAllByRole('table');
        await expect(tables).toHaveLength(1);
        const headers = within(tables[0]).getAllByRole('columnheader');
        await expect(headers).toHaveLength(7);
        await expect(canvasElement.querySelector('.ant-table-header, .ant-table-body')).toBeNull();

        const view = canvasElement.ownerDocument.defaultView!;
        const headerTop = headers[0].getBoundingClientRect().top;
        view.scrollTo(0, headerTop + 400);
        await waitFor(() => expect(Math.abs(headers[0].getBoundingClientRect().top)).toBeLessThanOrEqual(1));
        view.scrollTo(0, 0);
    },
};
// ---- Responsive presentation (docs/responsive-tables.md): the container decides, not the viewport.
// Measured fit: see caseHandoverListBands.ts.

const desktop = { viewport: { value: 'desktop', isRotated: false } } as const;
const TABLE_FROM = CASE_HANDOVER_LIST_BANDS.phoneBelow;

const inContainer =
    (width: number): Decorator =>
    (Story) =>
        (
            <div data-testid="container" style={{ width, maxWidth: '100%' }}>
                <Story />
            </div>
        );

/** Waits for the measured layout, then asserts nothing sticks out of the container, the table or the page. */
const expectLayout = async (canvasElement: HTMLElement, layout: 'wide' | 'phone') => {
    const list = within(canvasElement).getByTestId('case-handover-log');
    await waitFor(() => expect(list).toHaveAttribute('data-layout', layout));
    await within(canvasElement).findByText('6000');
    const container = within(canvasElement).getByTestId('container').getBoundingClientRect();
    canvasElement.querySelectorAll('table, tbody td').forEach((cell) => {
        const rect = cell.getBoundingClientRect();
        expect(rect.left).toBeGreaterThanOrEqual(container.left - 1);
        expect(rect.right).toBeLessThanOrEqual(container.right + 1);
    });
    const scroller = within(canvasElement).getByRole('table').parentElement!;
    await expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth);
    const root = canvasElement.ownerDocument.documentElement;
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    const row = canvasElement.querySelector('tbody tr') as HTMLElement;
    await expect(getComputedStyle(row).display).toBe(layout === 'phone' ? 'block' : 'table-row');
};

const longContent = { msw: { handlers: [http.get(ENDPOINT, pagedResponse(LONG_ENTRIES))] } };

/** Wide reference: the longest content in a roomy container stays a table. */
export const LongContent: Story = {
    globals: desktop,
    parameters: longContent,
    decorators: [inContainer(1440)],
    play: async ({ canvasElement }) => {
        await expectLayout(canvasElement, 'wide');
    },
};

/** Exactly at the threshold the seven columns still fit in German, the longest locale, with the longest content. */
export const AtTableThreshold: Story = {
    globals: desktop,
    parameters: longContent,
    decorators: [inContainer(TABLE_FROM)],
    play: async ({ canvasElement }) => {
        await expectLayout(canvasElement, 'wide');
    },
};

/** One pixel below it every request becomes a card instead of a cramped table. */
export const JustBelowTableThreshold: Story = {
    globals: desktop,
    parameters: longContent,
    decorators: [inContainer(TABLE_FROM - 1)],
    play: async ({ canvasElement }) => {
        await expectLayout(canvasElement, 'phone');
    },
};

/**
 * In the Logs page, under its sticky title row (the tab bar). Scrolling the rows keeps the table's header
 * row directly below the tab bar: neither slides under the other, and no frame covers the rows.
 */
export const InThePageUnderTheTabBar: Story = {
    globals: desktop,
    parameters: many,
    render: () => (
        <Page>
            <Page.Title>
                <div style={{ height: 48 }}>Fallübergaben · Fallteilung · Inaktivität · Löschprotokoll · Add-ons</div>
            </Page.Title>
            <CaseHandoverLogsPage />
        </Page>
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await canvas.findByText('6019');
        const tabBar = canvasElement.querySelector<HTMLElement>('[data-admin-page-header]')!;
        const headerCell = canvas.getAllByRole('columnheader')[0];
        const view = canvasElement.ownerDocument.defaultView!;
        view.scrollTo(0, headerCell.getBoundingClientRect().top + 500);
        await waitFor(() => {
            const barBottom = tabBar.getBoundingClientRect().bottom;
            expect(Math.abs(headerCell.getBoundingClientRect().top - barBottom)).toBeLessThanOrEqual(1);
        });
        view.scrollTo(0, 0);
    },
};
