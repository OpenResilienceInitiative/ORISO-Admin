import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor } from 'storybook/test';
import type { ConfigurationChangeEntry } from '../../../types/configurationLogs';
import {
    AGENCY_SCOPE,
    PLATFORM_SCOPE,
    TRAEGER_SCOPE,
    desktop,
    expectTableLayout,
    inContainer,
    phone,
    withScope,
} from '../../../utils/storybook/logStoryFixtures';
import { ConfigurationLogsPage } from './index';

// GET .../service/useradmin/configuration-changes (ORISO-UserService#1941); `*` matches any configured origin.
const ENDPOINT = '*/service/useradmin/configuration-changes';

const ENTRIES: ConfigurationChangeEntry[] = [
    {
        id: 4,
        changedAt: '2026-12-11T10:15:00Z',
        settingKey: 'deletion.chatType.MAIL.readWindow',
        settingGroup: 'DELETION',
        changedBy: { displayName: 'Abe Simpson', role: 'PLATFORM_ADMIN' },
        oldValue: 'P14D',
        newValue: 'P30D',
        appliesTo: 'NEW_ADVICE_SEEKERS',
        preset: null,
    },
    {
        id: 3,
        changedAt: '2026-12-10T08:00:00Z',
        settingKey: 'deletion.chatType.INTERNAL_GROUP_CHAT.retention',
        settingGroup: 'DELETION',
        changedBy: { displayName: 'Abe Simpson', role: 'PLATFORM_ADMIN' },
        oldValue: 'P90D',
        newValue: 'P30D',
        appliesTo: 'STAFF_IMMEDIATELY',
        preset: 'KDG_DEFAULTS',
    },
    {
        id: 2,
        changedAt: '2026-12-10T08:00:00Z',
        settingKey: 'deletion.chatType.LIVE_CHAT.retention',
        settingGroup: 'DELETION',
        changedBy: { displayName: null, role: 'PLATFORM_ADMIN' },
        oldValue: 'P2D',
        newValue: 'P1D',
        appliesTo: 'NEW_ADVICE_SEEKERS',
        preset: 'KDG_DEFAULTS',
    },
];

const LONG: ConfigurationChangeEntry[] = Array.from({ length: 20 }, (_, index) => ({
    ...ENTRIES[index % ENTRIES.length],
    id: 100 + index,
    settingKey: 'deletion.deletedAdviceSeekerNotice',
    changedBy: { displayName: 'Maria-Theresia von Hohenzollern-Sigmaringen', role: 'PLATFORM_ADMIN' },
}));

/** Answers like the UserService: filtered by `settingKey` when the request has one. */
const respond =
    (entries: ConfigurationChangeEntry[]) =>
    ({ request }: { request: Request }) => {
        const settingKey = new URL(request.url).searchParams.get('settingKey');
        const data = settingKey ? entries.filter((entry) => entry.settingKey === settingKey) : entries;
        return HttpResponse.json({ data, total: data.length, page: 1, perPage: 20 });
    };

/**
 * Konfiguration in the common log pattern (ORISO-Admin#1368): who changed which global setting, when, from what
 * to what, and whom it applies to. Every admin role reads the same entries. HTTP is mocked against the
 * contract of ORISO-UserService#1941.
 */
const meta = {
    component: ConfigurationLogsPage,
    parameters: { layout: 'padded', route: '/admin/logs/configuration' },
    globals: desktop,
    decorators: [withScope(PLATFORM_SCOPE)],
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, respond(ENTRIES)));
    },
} satisfies Meta<typeof ConfigurationLogsPage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Every change, newest first: old → new in words, the profile when one click caused it, "Unbekannt" without a name. */
export const WithChanges: Story = {
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('14 Tage → 30 Tage')).toBeVisible());
        await expect(canvas.getByText('2 Tage → 1 Tag')).toBeVisible();
        await expect(canvas.getAllByText('KDG-Defaults')).toHaveLength(2);
        await expect(canvas.getByText('Unbekannt')).toBeVisible();
        await expect(canvas.getByRole('columnheader', { name: 'Gilt für' })).toBeVisible();
    },
};

/** Opened from the Löschen card's "Gilt seit …": only that setting, chosen in the bar by name. */
export const DeepLinkedSetting: Story = {
    parameters: { route: '/admin/logs/configuration?settingKey=deletion.chatType.INTERNAL_GROUP_CHAT.retention' },
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('90 Tage → 30 Tage')).toBeVisible());
        await expect(canvas.queryByText('14 Tage → 30 Tage')).toBeNull();
        await expect(canvas.getAllByTitle('Interne Gruppenchats: Archivierte Besprechung löschen nach').length).toBe(1);
    },
};

/**
 * Opened from a "Gilt seit …" of a setting this log does not record yet (session policy): no "Keine Einträge",
 * which would read as "never changed", but a hint; the filter can be reset.
 */
export const DeepLinkedNotRecorded: Story = {
    parameters: { route: '/admin/logs/configuration?settingKey=sessionPolicy.asker' },
    play: async ({ canvas }) => {
        await waitFor(async () =>
            expect(
                await canvas.findByText('Der Verlauf dieser Einstellung wird hier noch nicht geführt.'),
            ).toBeVisible(),
        );
        await expect(canvas.queryByText('Keine Einträge')).toBeNull();
        await expect(canvas.getByRole('button', { name: 'Filter zurücksetzen' })).toBeVisible();
    },
};

/** Träger admin: the same entries; no Träger filter, no "Sie sehen Einträge von …" — the settings are global. */
export const TraegerAdmin: Story = {
    decorators: [withScope(TRAEGER_SCOPE)],
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('14 Tage → 30 Tage')).toBeVisible());
        await expect(canvas.queryByTestId('log-scope-hint')).toBeNull();
        await expect(canvas.queryByTestId('log-filter-tenant-locked')).toBeNull();
    },
};

/** Beratungsstellen-Admin: the same entries, read only. */
export const AgencyAdmin: Story = {
    decorators: [withScope(AGENCY_SCOPE)],
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('14 Tage → 30 Tage')).toBeVisible());
        await expect(canvas.queryByRole('combobox', { name: 'Beratungsstelle' })).toBeNull();
    },
};

/** No setting has been changed yet. */
export const Empty: Story = {
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, respond([])));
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

/** 400: a filter the server refused, with "Filter zurücksetzen". */
export const Refused: Story = {
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, () => new HttpResponse(null, { status: 400 })));
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByRole('alert')).toHaveTextContent('Dieser Filter wird nicht unterstützt');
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
        msw.use(http.get(ENDPOINT, respond(LONG)));
    },
    play: async ({ canvasElement }) => {
        await expectTableLayout(canvasElement, 'phone');
    },
};

/** Desktop at the table threshold with the longest content: six columns, no scrollbar. */
export const AtTableThreshold: Story = {
    decorators: [inContainer(900)],
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, respond(LONG)));
    },
    play: async ({ canvasElement }) => {
        await expectTableLayout(canvasElement, 'wide');
    },
};
