import type { Meta, StoryObj } from '@storybook/react-vite';
import type { QueryClient } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { Navigate, Route, Routes } from 'react-router-dom';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath the eslint node resolver can't see (resolves for tsc/Vite)
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { UserRole } from '../../../enums/UserRole';
import { DPA_GATE_KEY } from '../../../hooks/useDpaGate.hook';
import { popupsOf } from '../../../test/storyPopups';
import { setStoryAuth, withSeededAdminProviders } from '../../../utils/storybook/adminStoryDecorators';
import { AgencyPageEdit } from './index';
import { contactPersonReadHandlers } from '../../../utils/storybook/contactPersonStoryHandlers';

/**
 * Creating a Beratungsstelle as a Träger admin (tenantId 21). Every authenticated call is mocked: an
 * unmocked one 401s and force-logs-out the story.
 */
const DPA_GATE = '*/service/tenantadmin/21/dpa/gate';
let storyClient: QueryClient;

const baseHandlers = [
    http.get('*/service/topic*', () => HttpResponse.json([])),
    http.get('*/service/users/consultants/search*', () => HttpResponse.json({ total: 0, embedded: [] })),
    http.get('*/service/agencyadmin/agencies*', () => HttpResponse.json({ embedded: [], total: 0 })),
    http.get('*/service/tenant/*', () => HttpResponse.json({ id: 21, settings: {} })),
    http.get('*/service/tenantadmin/21', () => HttpResponse.json({ id: 21, name: 'Träger Nord', settings: {} })),
    ...contactPersonReadHandlers(),
];

const meta = {
    title: 'Pages/Agency/AgencyEditPage',
    component: AgencyPageEdit,
    parameters: { layout: 'fullscreen' },
    decorators: [
        (Story) => {
            // A Träger admin also holds agency-admin: creating a centre needs Agency.create (#1405).
            setStoryAuth([UserRole.TenantAdmin, UserRole.AgencyAdmin], 21);
            // The preview already provides a MemoryRouter at "/"; the page reads `:id` from the route.
            return withSeededAdminProviders(
                () => (
                    <Routes>
                        <Route path="/" element={<Navigate to="/admin/agency/add" replace />} />
                        <Route path="/admin/agency/:id" element={<Story />} />
                    </Routes>
                ),
                (client) => {
                    storyClient = client;
                },
            );
        },
    ],
} satisfies Meta<typeof AgencyPageEdit>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * AG2: the Träger has not signed the data processing agreement, so no centre can be created yet. This is a
 * permanent state, not an event: plain text with its title and two text actions inside the page, no box and
 * no pop-up.
 */
export const CreationBlockedByMissingDpa: Story = {
    parameters: {
        msw: {
            handlers: [
                http.get(DPA_GATE, () => HttpResponse.json({ dpaPublished: true, dpaSigned: false })),
                ...baseHandlers,
            ],
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(await canvas.findByText('Bestätigung der Vertragsunterlagen erforderlich')).toBeVisible();
        await expect(canvas.getByRole('button', { name: 'Erneut versuchen' })).toBeVisible();
        await expect(popupsOf(canvasElement)).toHaveLength(0);
    },
};

let gateRequests = 0;
let gateRecovered = false;
/** The gate cannot be read: the same blocked state; "Erneut versuchen" asks again and the form appears. */
export const GateUnavailableRetry: Story = {
    parameters: {
        msw: {
            handlers: [
                http.get(DPA_GATE, () => {
                    gateRequests += 1;
                    return gateRecovered
                        ? HttpResponse.json({ dpaPublished: true, dpaSigned: true, newCounsellingAllowed: true })
                        : new HttpResponse(null, { status: 500 });
                }),
                ...baseHandlers,
            ],
        },
    },
    beforeEach: () => {
        gateRequests = 0;
        gateRecovered = false;
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const retry = await canvas.findByRole('button', { name: 'Erneut versuchen' });
        // The page is blocked, with this button, while the first request still runs. A click then joins that
        // request instead of asking again, so wait until it has failed.
        await waitFor(() => expect(storyClient.getQueryState([DPA_GATE_KEY, 21])?.status).toBe('error'), {
            timeout: 5000,
        });
        const before = gateRequests;
        gateRecovered = true;
        await userEvent.click(retry);
        // The retried request passes through the mock service worker, which can take more than 1 s on CI.
        await waitFor(() => expect(gateRequests).toBeGreaterThan(before), { timeout: 5000 });
        await waitFor(() => expect(canvas.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull(), {
            timeout: 5000,
        });
    },
};
