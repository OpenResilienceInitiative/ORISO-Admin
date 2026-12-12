import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor } from 'storybook/test';
import type { CaseSharingChangeEntry } from '../../../types/caseSharingLogs';
import {
    PLATFORM_SCOPE,
    TRAEGER,
    TRAEGER_SCOPE,
    desktop,
    expectTableLayout,
    inContainer,
    phone,
    pickerHandlers,
    withScope,
} from '../../../utils/storybook/logStoryFixtures';
import { CaseSharingLogsPage } from './index';

// GET .../service/agencyadmin/agencies/case-sharing-changes — `*` matches any configured origin.
const ENDPOINT = '*/service/agencyadmin/agencies/case-sharing-changes';

const ENTRIES: CaseSharingChangeEntry[] = [
    {
        id: 3,
        agencyId: 12,
        agencyName: 'Suchtberatung Springfield',
        tenantId: 3,
        tenantName: TRAEGER,
        changedAt: '2026-12-10T09:12:00Z',
        changedBy: 'Spider Pig',
        changedByKind: 'PERSON',
        previousModel: 'NONE',
        newModel: 'CASE_HANDOVER',
        source: 'AGENCY_SETTINGS',
    },
    {
        id: 2,
        agencyId: 14,
        agencyName: 'Schwangerschaftsberatung Springfield',
        tenantId: 3,
        tenantName: TRAEGER,
        changedAt: '2026-12-02T07:40:00Z',
        changedBy: null,
        changedByKind: 'PERSON',
        previousModel: 'CASE_HANDOVER',
        newModel: 'TEAM_COUNSELLING',
        source: 'AGENCY_TYPE',
    },
    {
        id: 1,
        agencyId: 21,
        agencyName: 'Erziehungsberatung Shelbyville',
        tenantId: 7,
        tenantName: 'Diakonie Shelbyville',
        changedAt: '2026-11-28T14:03:00Z',
        changedBy: null,
        changedByKind: 'SYSTEM',
        previousModel: null,
        newModel: 'CASE_HANDOVER',
        source: 'AGENCY_CREATED',
    },
];

const LONG: CaseSharingChangeEntry[] = Array.from({ length: 20 }, (_, index) => ({
    ...ENTRIES[index % ENTRIES.length],
    id: 100 + index,
    tenantName: 'Caritas-Verband für die Erzdiözese Springfield-Shelbyville e. V.',
    agencyName: 'Psychologische Beratungsstelle für Ehe-, Familien- und Lebensfragen Springfield-Nord',
    changedBy: 'Maria-Theresia von Hohenzollern-Sigmaringen',
}));

const json = (entries: CaseSharingChangeEntry[]) => () => HttpResponse.json({ total: entries.length, entries });

/**
 * Fallteilung in the common log pattern (ORISO-Admin#1368): which case sharing model applied in which
 * Beratungsstelle from when. HTTP is mocked against the AgencyService contract of the open backend PR.
 */
const meta = {
    title: 'Organisms/Pages/Logs/CaseSharingLogs',
    component: CaseSharingLogsPage,
    parameters: { layout: 'padded', route: '/admin/logs/case-sharing' },
    globals: desktop,
    decorators: [withScope(PLATFORM_SCOPE)],
    beforeEach({ msw }) {
        msw.use(...pickerHandlers, http.get(ENDPOINT, json(ENTRIES)));
    },
} satisfies Meta<typeof CaseSharingLogsPage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Every switch, newest first: who by display name, "System" for the system, "Unbekannt" without a name. */
export const WithChanges: Story = {
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Keine → Fallübergabe')).toBeVisible());
        await waitFor(() => expect(canvas.getByText('Startmodell: Fallübergabe')).toBeVisible());
        await waitFor(() => expect(canvas.getByText('System')).toBeVisible());
        await waitFor(() => expect(canvas.getByText('Unbekannt')).toBeVisible());
    },
};

/** Träger admin: Träger locked, hint names it. */
export const TraegerAdmin: Story = {
    decorators: [withScope(TRAEGER_SCOPE)],
    // The AgencyService answers a Träger admin with their own Träger's changes only.
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, json(ENTRIES.filter((entry) => entry.tenantId === 3))));
    },
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Keine → Fallübergabe')).toBeVisible());
        await expect(canvas.queryByText('Diakonie Shelbyville')).toBeNull();
        await expect(canvas.getByTestId('log-scope-hint')).toHaveTextContent(TRAEGER);
    },
};

/** No Beratungsstelle has switched its model yet. */
export const Empty: Story = {
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, json([])));
    },
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Keine Einträge')).toBeVisible());
    },
};

/** Backend failure (500): error state with retry. */
export const ErrorState: Story = {
    name: 'Error',
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, () => new HttpResponse(null, { status: 500 })));
    },
    play: async ({ canvas }) => {
        await waitFor(async () =>
            expect(await canvas.findByRole('button', { name: 'Erneut versuchen' })).toBeVisible(),
        );
    },
};

/** 403: said in place, no retry. */
export const Forbidden: Story = {
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, () => new HttpResponse(null, { status: 403 })));
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByRole('alert')).toHaveTextContent('Keine Berechtigung');
        await expect(canvas.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull();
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
