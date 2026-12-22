import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor } from 'storybook/test';
import type { InactiveAccountAuditLogEntry } from '../../../types/inactiveAccountAuditLogs';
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
import { InactiveAccountAuditLogsPage } from './index';

// GET .../service/users/inactive-accounts/audit-logs — `*` matches any configured origin.
const ENDPOINT = '*/service/users/inactive-accounts/audit-logs';

const ENTRIES: InactiveAccountAuditLogEntry[] = [
    {
        id: 3,
        accountRole: 'CONSULTANT',
        accountId: '8d1f6c1e-0000-4000-8000-000000000001',
        accountName: 'Moe Szyslak',
        accountTenantId: 3,
        accountTenantName: TRAEGER,
        lastActivityAt: '2026-06-13T08:00:00Z',
        thresholdDays: 180,
        recipientAdminId: 'a-1',
        recipientAdminName: 'Spider Pig',
        // Sent to platform admins only; never shown.
        recipientEmail: 'spider.pig@example.org',
        emailDispatched: true,
        createDate: '2026-12-10T02:00:00Z',
    },
    {
        id: 2,
        accountRole: 'ASKER',
        accountId: '8d1f6c1e-0000-4000-8000-000000000002',
        accountName: null,
        accountTenantId: 3,
        accountTenantName: TRAEGER,
        lastActivityAt: null,
        thresholdDays: 365,
        recipientAdminId: 'a-1',
        recipientAdminName: 'Spider Pig',
        emailDispatched: false,
        createDate: '2026-12-09T02:00:00Z',
    },
    {
        id: 1,
        accountRole: 'ADMIN',
        accountId: '8d1f6c1e-0000-4000-8000-000000000003',
        accountName: 'Sideshow Bob',
        accountTenantId: 7,
        accountTenantName: 'Diakonie Shelbyville',
        lastActivityAt: '2026-05-01T08:00:00Z',
        thresholdDays: 180,
        recipientAdminId: 'a-2',
        recipientAdminName: null,
        emailDispatched: true,
        createDate: '2026-12-08T02:00:00Z',
    },
];

const LONG: InactiveAccountAuditLogEntry[] = Array.from({ length: 20 }, (_, index) => ({
    ...ENTRIES[index % ENTRIES.length],
    id: 100 + index,
    accountName: 'Maria-Theresia von Hohenzollern-Sigmaringen',
    accountTenantName: 'Caritas-Verband für die Erzdiözese Springfield-Shelbyville e. V.',
}));

const json = (entries: InactiveAccountAuditLogEntry[]) => () =>
    HttpResponse.json({ data: entries, total: entries.length, page: 1, perPage: 20 });

/**
 * Inaktivität in the common log pattern (ORISO-Admin#1368): accounts by name, never by ID; the recipient's
 * e-mail address is never shown. Platform and Träger admins; no Beratungsstelle filter.
 */
const meta = {
    title: 'Organisms/Pages/Logs/InactiveAccountAuditLogs',
    component: InactiveAccountAuditLogsPage,
    parameters: { layout: 'padded', route: '/admin/logs/inactive-accounts' },
    globals: desktop,
    decorators: [withScope(PLATFORM_SCOPE)],
    beforeEach({ msw }) {
        msw.use(...pickerHandlers, http.get(ENDPOINT, json(ENTRIES)));
    },
} satisfies Meta<typeof InactiveAccountAuditLogsPage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Platform admin: names, "System" as actor, no IDs and no e-mail addresses. */
export const Platform: Story = {
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Moe Szyslak')).toBeVisible());
        await expect(canvas.getAllByText('System').length).toBe(3);
        await expect(canvas.queryByText(/example\.org|8d1f6c1e/)).toBeNull();
        await expect(canvas.queryByRole('combobox', { name: 'Beratungsstelle' })).toBeNull();
    },
};

/** Träger admin (new with #1368): their own Träger, locked. */
export const TraegerAdmin: Story = {
    decorators: [withScope(TRAEGER_SCOPE)],
    // The UserService answers a Träger admin with the accounts of their own Träger only.
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, json(ENTRIES.filter((entry) => entry.accountTenantId === 3))));
    },
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Moe Szyslak')).toBeVisible());
        await expect(canvas.queryByText(/Diakonie Shelbyville|Sideshow Bob/)).toBeNull();
        await expect(canvas.getByTestId('log-scope-hint')).toHaveTextContent(`Sie sehen Einträge von ${TRAEGER}.`);
        await waitFor(() => expect(canvas.getByTestId('log-filter-tenant-locked')).toBeVisible());
    },
};

/** Nothing recorded in the chosen period. */
export const Empty: Story = {
    beforeEach({ msw }) {
        msw.use(http.get(ENDPOINT, json([])));
    },
    play: async ({ canvas }) => {
        await waitFor(async () => expect(await canvas.findByText('Keine Einträge')).toBeVisible());
    },
};

/** 403 (e.g. a Beratungsstellen-Admin through a link): "Keine Berechtigung", no retry. */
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
