import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse, delay } from 'msw';
import { expect, waitFor } from 'storybook/test';
import { Page } from '../../../components/Page';
import type { CaseHandoverLogEntry } from '../../../types/caseHandoverLogs';
import {
    AGENCY_SCOPE,
    PLATFORM_SCOPE,
    TRAEGER,
    TRAEGER_SCOPE,
    desktop,
    expectTableLayout,
    inContainer,
    ownAgencyPickerHandlers,
    OWN_AGENCY_ID,
    phone,
    pickerHandlers,
    withScope,
} from '../../../utils/storybook/logStoryFixtures';
import { CaseHandoverLogsPage } from './index';

// GET .../service/users/case-handover/logs — `*` matches any configured origin.
const ENDPOINT = '*/service/users/case-handover/logs';

const ENTRIES: CaseHandoverLogEntry[] = [
    {
        requestId: 1,
        sessionId: 5012,
        tenantId: 3,
        tenantName: TRAEGER,
        agencyId: 12,
        agencyName: 'Suchtberatung Springfield',
        status: 'GRANTED',
        auditOutcome: 'ACCESS_GRANTED',
        reasonCode: 'PLANNED_ABSENCE',
        reasonLabel: 'Planned absence',
        explanation: '',
        clientConsentRequired: false,
        createdAt: '2026-12-11T13:32:00Z',
        requesterConsultantId: 'c-1',
        requesterName: 'Ned Flanders',
        previousConsultantId: 'c-2',
        previousName: 'Marge Simpson',
    },
    {
        requestId: 2,
        sessionId: 4711,
        tenantId: 3,
        tenantName: TRAEGER,
        agencyId: 14,
        agencyName: 'Schwangerschaftsberatung Springfield',
        status: 'PENDING_CLIENT_CONSENT',
        auditOutcome: 'PENDING_CLIENT_CONSENT',
        reasonCode: 'UNPLANNED_ABSENCE',
        reasonLabel: 'Unplanned absence',
        explanation: '',
        clientConsentRequired: true,
        createdAt: '2026-12-10T15:48:00Z',
        requesterConsultantId: 'c-3',
        requesterName: 'Helen Lovejoy',
        previousConsultantId: 'c-4',
        previousName: 'Edna Krabappel',
    },
    {
        requestId: 3,
        sessionId: 4802,
        tenantId: 7,
        tenantName: 'Diakonie Shelbyville',
        agencyId: 21,
        agencyName: 'Erziehungsberatung Shelbyville',
        status: 'WITHDRAWN',
        // Was shown as the raw code on Dev; now German text.
        auditOutcome: 'ACCESS_REQUEST_WITHDRAWN',
        reasonCode: 'ASSIGNMENT_ENDED',
        reasonLabel: 'Assignment ended',
        explanation: '',
        clientConsentRequired: false,
        createdAt: '2026-12-09T10:20:00Z',
        requesterConsultantId: 'c-5',
        // The login is in the payload but never shown; without a name the cell says "Unbekannt".
        requesterUsername: 'otto_at_oriso.org',
        requesterName: null,
        previousConsultantId: 'c-6',
        previousName: 'Lisa Simpson',
    },
];

const MANY: CaseHandoverLogEntry[] = Array.from({ length: 45 }, (_, index) => ({
    ...ENTRIES[index % ENTRIES.length],
    requestId: 100 + index,
    sessionId: 6000 + index,
}));

const LONG: CaseHandoverLogEntry[] = MANY.slice(0, 20).map((entry) => ({
    ...entry,
    tenantName: 'Caritas-Verband für die Erzdiözese Springfield-Shelbyville e. V.',
    agencyName: 'Psychologische Beratungsstelle für Ehe-, Familien- und Lebensfragen Springfield-Nord',
    requesterName: 'Maria-Theresia von Hohenzollern-Sigmaringen',
    previousName: 'Hans-Joachim Oberhauser-Lindenberg',
    status: 'GRANTED_PENDING_CLIENT_OPTOUT',
}));

/** Pages like the backend: `page` and `perPage` from the query, the total of all entries. */
const paged =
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

/**
 * Fallübergaben in the common log pattern (ORISO-Admin#1368): intro, scope hint, the one filter bar, the
 * six-column table. HTTP is mocked against the UserService contract of the open backend PR.
 */
const meta = {
    title: 'Organisms/Pages/Logs/CaseHandoverLogs',
    component: CaseHandoverLogsPage,
    parameters: { layout: 'padded', route: '/admin/logs/case-handover' },
    globals: desktop,
    decorators: [withScope(PLATFORM_SCOPE)],
    beforeEach({ msw }) {
        msw.use(...pickerHandlers, http.get(ENDPOINT, paged(ENTRIES)));
    },
} satisfies Meta<typeof CaseHandoverLogsPage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Platform admin: every Träger, names only, raw audit codes in German. */
export const Platform: Story = {
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Fall 5012')).toBeVisible());
        await waitFor(() => expect(canvas.getByText('Marge Simpson → Ned Flanders')).toBeVisible());
        await waitFor(() => expect(canvas.getByText(/Anfrage zurückgezogen/)).toBeVisible());
        await expect(canvas.queryByText(/ACCESS_REQUEST_WITHDRAWN|_at_oriso/)).toBeNull();
        await expect(canvas.getAllByText('Unbekannt').length).toBeGreaterThan(0);
        await expect(canvas.queryByTestId('log-scope-hint')).toBeNull();
    },
};

/** Träger admin: the Träger filter is locked and the hint names the Träger. */
export const TraegerAdmin: Story = {
    decorators: [withScope(TRAEGER_SCOPE)],
    // The UserService answers a Träger admin with their own Träger's rows only.
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, paged(ENTRIES.filter((entry) => entry.tenantId === 3))));
    },
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Fall 5012')).toBeVisible());
        await expect(canvas.queryByText('Diakonie Shelbyville')).toBeNull();
        await expect(canvas.getByTestId('log-scope-hint')).toHaveTextContent(`Sie sehen Einträge von ${TRAEGER}.`);
        await waitFor(() => expect(canvas.getByTestId('log-filter-tenant-locked')).toBeVisible());
        await waitFor(async () => expect(await canvas.findByText('Fall 5012')).toBeVisible());
    },
};

/** Beratungsstellen-Admin: locked Träger, "Ihrer Beratungsstellen". */
export const StellenAdmin: Story = {
    decorators: [withScope(AGENCY_SCOPE)],
    // A Beratungsstellen-Admin gets the rows of their own Beratungsstellen only.
    beforeEach({ msw }) {
        msw.use(
            ...ownAgencyPickerHandlers,
            http.get(ENDPOINT, paged(ENTRIES.filter((entry) => entry.agencyId === OWN_AGENCY_ID))),
        );
    },
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Fall 5012')).toBeVisible());
        await expect(canvas.queryByText('Schwangerschaftsberatung Springfield')).toBeNull();
        await expect(canvas.queryByText('Diakonie Shelbyville')).toBeNull();
        await expect(canvas.getByTestId('log-scope-hint')).toHaveTextContent(
            'Sie sehen Einträge Ihrer Beratungsstellen.',
        );
        await waitFor(() =>
            expect(canvas.getByRole('combobox', { name: 'Beratungsstelle' })).toHaveAttribute(
                'placeholder',
                'Meine Beratungsstellen',
            ),
        );
    },
};

/** A deep link with filters: the request carries plain days and repeated `type`, the bar shows them. */
export const DeepLinkFiltered: Story = {
    parameters: { route: '/admin/logs/case-handover?from=2026-12-01&to=2026-12-11&type=GRANTED&type=WITHDRAWN' },
    beforeEach({ msw }) {
        msw.use(
            http.get(ENDPOINT, ({ request }) => {
                const query = new URL(request.url).searchParams;
                const ok =
                    query.get('from') === '2026-12-01' &&
                    query.get('to') === '2026-12-11' &&
                    query.getAll('type').join(',') === 'GRANTED,WITHDRAWN';
                return HttpResponse.json({ data: ok ? ENTRIES.slice(0, 1) : [], total: ok ? 1 : 0 });
            }),
        );
    },
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Fall 5012')).toBeVisible());
        await expect(canvas.getByLabelText('Von')).toHaveValue('2026-12-01');
        await expect(canvas.getByRole('button', { name: 'Zurücksetzen' })).toBeEnabled();
    },
};

/** Request in flight: skeleton rows. */
export const Loading: Story = {
    beforeEach({ msw }) {
        msw.use(
            http.get(ENDPOINT, async () => {
                await delay('infinite');
                return HttpResponse.json({ data: [], total: 0 });
            }),
        );
    },
    play: async ({ canvas }) => {
        await waitFor(() => expect(canvas.getByText('Protokoll wird geladen …')).toBeVisible());
    },
};

/** Nothing in the chosen period. */
export const Empty: Story = {
    parameters: { route: '/admin/logs/case-handover?from=2026-12-01' },
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, () => HttpResponse.json({ data: [], total: 0 })));
    },
    play: async ({ canvas }) => {
        await waitFor(async () =>
            expect(await canvas.findByText('Keine Einträge im gewählten Zeitraum')).toBeVisible(),
        );
        await waitFor(() => expect(canvas.getByRole('button', { name: 'Filter zurücksetzen' })).toBeVisible());
    },
};

/** Backend failure (500): error state with "Erneut versuchen". */
export const ErrorState: Story = {
    name: 'Error',
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, () => new HttpResponse(null, { status: 500 })));
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByRole('alert')).toHaveTextContent('Das Protokoll konnte nicht geladen werden');
        await waitFor(() => expect(canvas.getByRole('button', { name: 'Erneut versuchen' })).toBeVisible());
    },
};

/** 403: "Keine Berechtigung" in place, no redirect and no retry. */
export const Forbidden: Story = {
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, () => new HttpResponse(null, { status: 403 })));
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByRole('alert')).toHaveTextContent('Keine Berechtigung');
        await expect(canvas.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull();
    },
};

/** Exactly at the table threshold, the longest content still fits as a table. */
export const LongContentAtThreshold: Story = {
    decorators: [inContainer(900)],
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, paged(LONG)));
    },
    play: async ({ canvasElement }) => {
        await expectTableLayout(canvasElement, 'wide');
    },
};

/** Phone 390: the filter bar folds behind "Filter", the entries become cards. */
export const PhoneCards: Story = {
    globals: phone,
    decorators: [inContainer(390)],
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, paged(LONG)));
    },
    play: async ({ canvas, canvasElement }) => {
        await waitFor(() => expect(canvas.getByRole('button', { name: /^Filter/ })).toBeVisible());
        await expectTableLayout(canvasElement, 'phone');
    },
};

/**
 * In the Logs page, under its sticky title row (the tab bar). Scrolling keeps the table's header row
 * directly below the tab bar (Admin#1767).
 */
export const InThePageUnderTheTabBar: Story = {
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, paged(MANY)));
    },
    render: () => (
        <Page>
            <Page.Title>
                <div style={{ height: 48 }}>Fallübergaben · Supervision · Fallteilung · Inaktivität</div>
            </Page.Title>
            <CaseHandoverLogsPage />
        </Page>
    ),
    play: async ({ canvas, canvasElement }) => {
        await canvas.findByText('Fall 6019');
        const tabBar = canvasElement.querySelector<HTMLElement>('[data-admin-page-header]') as HTMLElement;
        const headerCell = canvas.getAllByRole('columnheader')[0];
        const view = canvasElement.ownerDocument.defaultView as Window;
        view.scrollTo(0, headerCell.getBoundingClientRect().top + 500);
        await waitFor(() => {
            const barBottom = tabBar.getBoundingClientRect().bottom;
            expect(Math.abs(headerCell.getBoundingClientRect().top - barBottom)).toBeLessThanOrEqual(1);
        });
        view.scrollTo(0, 0);
    },
};
