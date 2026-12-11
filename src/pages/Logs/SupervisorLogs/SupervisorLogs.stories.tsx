import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse, delay } from 'msw';
import { expect, waitFor } from 'storybook/test';
import type { SupervisorLogEntry } from '../../../types/supervisorLogs';
import {
    AGENCY_SCOPE,
    PLATFORM_SCOPE,
    TRAEGER,
    desktop,
    expectTableLayout,
    inContainer,
    ownAgencyPickerHandlers,
    OWN_AGENCY_ID,
    phone,
    pickerHandlers,
    withScope,
} from '../../../utils/storybook/logStoryFixtures';
import { SupervisorLogsPage } from './index';

// GET .../service/users/supervisors/logs — `*` matches any configured origin.
const ENDPOINT = '*/service/users/supervisors/logs';

const ENTRIES: SupervisorLogEntry[] = [
    {
        relationId: 31,
        sessionId: 261,
        tenantId: 3,
        tenantName: TRAEGER,
        agencyId: 12,
        agencyName: 'Suchtberatung Springfield',
        action: 'REPLACED',
        eventDate: '2026-12-10T13:00:00Z',
        supervisorConsultantId: 'c-blinky',
        supervisorUsername: 'blinky_at_oriso.org',
        supervisorName: 'Blinky Fish',
        previousSupervisorConsultantId: 'c-mona',
        previousSupervisorName: 'Mona Simpson',
        actorConsultantId: 'c-bart',
        actorName: 'Bart Simpson',
        notes: 'Mona Simpson ist ab Dezember in Elternzeit.',
    },
    {
        relationId: 30,
        sessionId: 261,
        tenantId: 3,
        tenantName: TRAEGER,
        agencyId: 12,
        agencyName: 'Suchtberatung Springfield',
        action: 'ADDED',
        eventDate: '2026-12-09T08:40:00Z',
        supervisorConsultantId: 'c-mona',
        supervisorName: 'Mona Simpson',
        actorConsultantId: 'c-bart',
        actorName: 'Bart Simpson',
        notes: 'Fallbesprechung zur Gesprächsführung',
    },
    {
        relationId: 12,
        sessionId: 198,
        tenantId: 3,
        tenantName: TRAEGER,
        agencyId: 14,
        agencyName: 'Schwangerschaftsberatung Springfield',
        action: 'REMOVED',
        eventDate: '2026-12-01T15:30:00Z',
        supervisorConsultantId: 'c-edna',
        supervisorName: 'Edna Krabappel',
        // Removals recorded before #2494 have no actor: "Unbekannt", never a login.
        actorConsultantId: null,
        actorUsername: null,
        actorName: null,
    },
];

const LONG: SupervisorLogEntry[] = Array.from({ length: 20 }, (_, index) => ({
    ...ENTRIES[index % ENTRIES.length],
    relationId: 100 + index,
    tenantName: 'Caritas-Verband für die Erzdiözese Springfield-Shelbyville e. V.',
    agencyName: 'Psychologische Beratungsstelle für Ehe-, Familien- und Lebensfragen Springfield-Nord',
    supervisorName: 'Maria-Theresia von Hohenzollern-Sigmaringen',
    previousSupervisorName: 'Hans-Joachim Oberhauser-Lindenberg',
}));

const json = (entries: SupervisorLogEntry[]) => () => HttpResponse.json({ data: entries, total: entries.length });

/**
 * Supervision in the common log pattern (ORISO-Admin#1368): its own tab, same rights as Fallübergaben,
 * platform admin included (decision 3A). A swap is one entry, old → new.
 */
const meta = {
    title: 'Organisms/Pages/Logs/SupervisorLogs',
    component: SupervisorLogsPage,
    parameters: { layout: 'padded', route: '/admin/logs' },
    globals: desktop,
    decorators: [withScope(PLATFORM_SCOPE)],
    beforeEach({ msw }) {
        msw.use(...pickerHandlers, http.get(ENDPOINT, json(ENTRIES)));
    },
} satisfies Meta<typeof SupervisorLogsPage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Platform admin (new with #1368): a swap reads old → new; additions and removals name the supervisor. */
export const Filled: Story = {
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Mona Simpson → Blinky Fish')).toBeVisible());
        await waitFor(() => expect(canvas.getByText('Supervision durch Edna Krabappel beendet')).toBeVisible());
        await expect(canvas.getAllByText('Unbekannt').length).toBeGreaterThan(0);
        await expect(canvas.queryByText(/_at_oriso/)).toBeNull();
    },
};

/** Beratungsstellen-Admin: their own Beratungsstellen, Träger locked. */
export const StellenAdmin: Story = {
    decorators: [withScope(AGENCY_SCOPE)],
    // A Beratungsstellen-Admin gets the rows of their own Beratungsstellen only.
    beforeEach({ msw }) {
        msw.use(
            ...ownAgencyPickerHandlers,
            http.get(ENDPOINT, json(ENTRIES.filter((entry) => entry.agencyId === OWN_AGENCY_ID))),
        );
    },
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Mona Simpson → Blinky Fish')).toBeVisible());
        await expect(canvas.queryByText('Schwangerschaftsberatung Springfield')).toBeNull();
        await expect(canvas.getByTestId('log-scope-hint')).toHaveTextContent(
            'Sie sehen Einträge Ihrer Beratungsstellen.',
        );
        await waitFor(() => expect(canvas.getByTestId('log-filter-tenant-locked')).toBeVisible());
    },
};

/** Nothing recorded yet. */
export const Empty: Story = {
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, json([])));
    },
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Keine Einträge')).toBeVisible());
    },
};

/** Request in flight. */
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

/** 403 stays on the page: "Keine Berechtigung", no retry (before #1368 it left for the access-denied page). */
export const Forbidden: Story = {
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, () => new HttpResponse(null, { status: 403 })));
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByRole('alert')).toHaveTextContent('Keine Berechtigung');
    },
};

/** Phone 390: cards. */
export const PhoneCards: Story = {
    globals: phone,
    decorators: [inContainer(390)],
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, json(LONG)));
    },
    play: async ({ canvasElement }) => {
        await expectTableLayout(canvasElement, 'phone');
    },
};
