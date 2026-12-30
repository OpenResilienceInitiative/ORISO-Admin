import type { Meta, StoryObj } from '@storybook/react-vite';
import type { QueryClient } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
// eslint-disable-next-line import/no-unresolved -- valid `storybook` package-exports subpath; the eslint resolver predates exports maps
import { expect, waitFor } from 'storybook/test';
import { UserRole } from '../../enums/UserRole';
import { USER_DATA_KEY } from '../../hooks/useUserData.hook';
import { setStoryAuth, withSeededAdminProviders } from '../../utils/storybook/adminStoryDecorators';
import { HomePage } from './HomePage';
import { homeFactKey } from './useHomeFacts';
import { contactCoverageHandlers } from '../../utils/storybook/contactPersonStoryHandlers';
import { horizontalOverflow } from '../../utils/storybook/horizontalOverflow';
import { PHONE_TEXT_200_GLOBALS, expectRootTextAt200 } from '../../utils/storybook/textScaleStory';

/** Counts as `useHomeFacts` caches them for the story's tenant; a story needs no network. */
const seedFacts = (tenantId: number, facts: Record<string, unknown>) => (client: QueryClient) => {
    client.setQueryData([USER_DATA_KEY], { firstName: 'Kim' });
    Object.entries(facts).forEach(([key, value]) => client.setQueryData(homeFactKey(tenantId, key), value));
};

/** Requests the page and its providers make on mount; without them the global error toast covers the greeting. */
const BASE_HANDLERS = [
    http.get('*/service/users/data', () => HttpResponse.json({ firstName: 'Kim' })),
    http.get('*/service/tenant/public/*', () => HttpResponse.json({ id: 1, name: 'Demo', settings: {} })),
    // The navigation asks for add-on apps with an entry of their own; none here.
    http.get('*/service/addons/registry', () => HttpResponse.json({ contract: 'oriso-addon/v1', addons: [] })),
];

/** The DPA status comes from the gate's shared query, so stories answer the endpoint instead of seeding it. */
const dpaStatus = (status: string | null) =>
    http.get('*/service/tenantadmin/:tenantId/dpa/status', () =>
        status ? HttpResponse.json({ status }) : new HttpResponse(null, { status: 500 }),
    );

type SmtpState = 'platform' | 'own-incomplete' | 'own-complete';

/**
 * The own tenant as the tenant service returns it. Home re-reads it on every visit,
 * so stories answer the endpoints instead of seeding the fact; `null` = unreachable.
 */
const ownTenant = (smtp: SmtpState | null) => {
    const record = smtp && {
        id: 7,
        name: 'Caritas Süd',
        content: { claim: 'Wir sind für Sie da' },
        theming: { logo: 'data:image/png;base64,AA==' },
        settings:
            smtp === 'platform'
                ? { smtpMode: 'PLATFORM' }
                : {
                      smtpMode: 'OWN',
                      smtp: {
                          host: 'mail.caritas-sued.example',
                          port: 587,
                          username: 'beratung',
                          from: 'beratung@caritas-sued.example',
                          passwordSet: smtp === 'own-complete',
                      },
                  },
    };
    const answer = () => (record ? HttpResponse.json(record) : new HttpResponse(null, { status: 500 }));
    return [http.get('*/service/tenantadmin/:tenantId', answer), http.get('*/service/tenant/:tenantId', answer)];
};

const TRAEGER_ROLES = [UserRole.TenantAdmin, UserRole.AgencyAdmin, UserRole.UserAdmin];

/** The page fades in; wait until an element is really visible before asserting on the rest. */
const visible = (element: () => HTMLElement) =>
    waitFor(() => {
        const node = element();
        expect(node).toBeVisible();
        return node;
    });

const meta = {
    title: 'Pages/Home',
    component: HomePage,
    parameters: {
        layout: 'fullscreen',
        msw: { handlers: BASE_HANDLERS },
    },
} satisfies Meta<typeof HomePage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Platform admin at the very start: no Träger yet, so the checklist leads. */
export const PlatformAdminFirstLogin: Story = {
    parameters: { msw: { handlers: [...BASE_HANDLERS, ...ownTenant('platform'), ...contactCoverageHandlers([])] } },
    decorators: [
        (Story) => {
            setStoryAuth([UserRole.TenantAdmin, UserRole.AgencyAdmin], 0);
            return withSeededAdminProviders(
                Story,
                seedFacts(0, {
                    tenants: 0,
                    agencies: 0,
                    consultants: 0,
                    'invites-tenant': { PREPARED: 0 },
                    'invites-unit': { INVITED: 2 },
                }),
            );
        },
    ],
    play: async ({ canvas }) => {
        const hero = await visible(() => canvas.getByRole('banner'));
        await expect(canvas.getByRole('link', { name: /^(Träger einladen|Invite an organisation)$/ })).toHaveAttribute(
            'href',
            '/admin/links/tenants',
        );
        // Home offers no tour entry: tours start from the "?" launcher or Mein Account.
        await expect(hero).not.toHaveTextContent(/Rundgang|tour/i);
        const current = canvas.getByRole('link', { current: 'step' });
        await expect(current).toHaveAccessibleName(/^(Ersten Träger einladen|Invite your first organisation)/);
        await expect(current).toHaveAccessibleName(/(Weiter|Continue)$/);
        await expect(canvas.getByText(/^(Platzhalter · ca\. 3 Min\.|Placeholder · approx\. 3 min)$/)).toBeVisible();
        await expect(
            canvas.getByRole('link', {
                name: /^(Beratungsstellen-Admin einladen|Invite counselling centre admins)$/,
            }),
        ).toHaveAttribute('href', '/admin/links/counsellor');
    },
};

/** Träger admin (usual role bundle) halfway through: one Beratungsstelle, invitations out, one stuck. */
export const TraegerAdmin: Story = {
    parameters: {
        msw: {
            handlers: [
                ...BASE_HANDLERS,
                dpaStatus('UNSIGNED'),
                ...ownTenant('own-incomplete'),
                ...contactCoverageHandlers([{ id: 11, name: 'Beratungsstelle Mitte', covered: true }]),
            ],
        },
    },
    decorators: [
        (Story) => {
            setStoryAuth(TRAEGER_ROLES, 7);
            return withSeededAdminProviders(
                Story,
                seedFacts(7, {
                    // Own mail server not finished (#1374); the AVV is still unsigned (handler below).
                    agencies: 1,
                    consultants: 0,
                    'invites-unit': { INVITED: 3, NEEDS_ACTION: 1, DONE: 0 },
                }),
            );
        },
    ],
    play: async ({ canvas }) => {
        await visible(() => canvas.getByRole('banner'));
        // The AVV status arrives from the DPA endpoint after the first paint; until then the step is "unknown".
        await waitFor(() =>
            expect(canvas.getByRole('link', { current: 'step' })).toHaveAccessibleName(
                /^(Auftragsverarbeitungsvertrag|Sign the data processing)/,
            ),
        );
        await expect(
            canvas.getByRole('link', { name: /^(Einladen|Invite)\s*(1 braucht Aktion|1 needs action)$/ }),
        ).toBeVisible();
        await expect(
            canvas.getByRole('link', { name: /^E-?mail[ -]server.*(Unvollständig|Incomplete)$/i }),
        ).toBeVisible();
        await expect(
            canvas.getByRole('link', { name: /^(Beratungsstellen-Admin einladen|Invite counselling centre admins)$/ }),
        ).toBeVisible();
        await expect(canvas.getByRole('link', { name: /^(Beratungsstellen|Counselling centres)\s*1$/ })).toBeVisible();
    },
};

/**
 * Beratungsstellen admin: their agency, invitations, nothing from Träger level. The centre has its postcode
 * but no topic and is not active yet, so "Beratungsstelle vervollständigen" stays open and says what is
 * missing (ORISO-Frontend#2926).
 */
export const BeratungsstellenAdmin: Story = {
    parameters: {
        msw: {
            handlers: [
                ...BASE_HANDLERS,
                // Home re-reads the centre on every visit: one centre with a postcode, but no topic and inactive.
                http.get('*/service/agencyadmin/agencies', () =>
                    HttpResponse.json({
                        _embedded: [{ _embedded: { id: 1, postcode: '10115', topics: [], offline: true } }],
                        total: 1,
                    }),
                ),
                // Only the coverage POST is used; the centre list above wins over its GET.
                ...contactCoverageHandlers([{ id: 1, name: '', covered: true }]),
            ],
        },
    },
    decorators: [
        (Story) => {
            setStoryAuth([UserRole.RestrictedAgencyAdmin, UserRole.UserAdmin], 7);
            return withSeededAdminProviders(
                Story,
                seedFacts(7, {
                    agencies: 1,
                    consultants: 4,
                    'invites-unit': { INVITED: 2 },
                }),
            );
        },
    ],
    play: async ({ canvas }) => {
        await visible(() => canvas.getByRole('banner'));
        await expect(
            canvas.getAllByRole('link', { name: /^(Beratende einladen|Invite counsellors)$/ })[0],
        ).toHaveAttribute('href', '/admin/links/counsellor');
        await expect(
            canvas.queryByRole('link', {
                name: /^(Beratungsstellen-Admin einladen|Invite counselling centre admins)$/,
            }),
        ).toBeNull();
        await expect(canvas.queryByText(/Träger/)).toBeNull();
        await expect(
            await canvas.findByText(/mindestens ein Thema .* aktiv schalten|at least one topic .* switch .* active/),
        ).toBeVisible();
    },
};

/** Träger admin with everything set up: the checklist is gone, the own mail server reads "set up". */
export const AllStepsDone: Story = {
    parameters: {
        msw: {
            handlers: [
                ...BASE_HANDLERS,
                dpaStatus('VALID'),
                ...ownTenant('own-complete'),
                ...contactCoverageHandlers([
                    { id: 11, name: 'Beratungsstelle Mitte', covered: true },
                    { id: 12, name: 'Beratungsstelle Nord', covered: true },
                    { id: 13, name: 'Beratungsstelle Süd', covered: true },
                ]),
            ],
        },
    },
    decorators: [
        (Story) => {
            setStoryAuth(TRAEGER_ROLES, 7);
            return withSeededAdminProviders(
                Story,
                seedFacts(7, {
                    agencies: 3,
                    consultants: 12,
                    'invites-unit': { INVITED: 1, DONE: 12 },
                }),
            );
        },
    ],
    play: async ({ canvas }) => {
        await visible(() => canvas.getByRole('banner'));
        await waitFor(() =>
            expect(canvas.queryByRole('region', { name: /^(Erste Schritte|First steps)$/ })).toBeNull(),
        );
        await expect(canvas.getByRole('link', { name: /^E-?mail[ -]server.*(Eingerichtet|Set up)$/i })).toBeVisible();
        await expect(canvas.queryByText(/braucht Aktion|brauchen Aktion|need(s)? action/)).toBeNull();
    },
};

/** Nothing could be loaded: steps say so in text, none leads, no counts, no badge. */
export const UnknownFacts: Story = {
    parameters: {
        msw: {
            handlers: [
                ...BASE_HANDLERS,
                dpaStatus(null),
                ...ownTenant(null),
                // Answers without a total: Home must show "unknown", not zero.
                http.get('*/service/agencyadmin/agencies', () => HttpResponse.json({})),
                http.get('*/service/users/consultants/search', () => HttpResponse.json({})),
                http.get('*/service/useradmin/account-invites', () => HttpResponse.json({})),
            ],
        },
    },
    decorators: [
        (Story) => {
            setStoryAuth(TRAEGER_ROLES, 7);
            return withSeededAdminProviders(Story, seedFacts(7, {}));
        },
    ],
    play: async ({ canvas }) => {
        const checklist = await visible(() => canvas.getByRole('region', { name: /^(Erste Schritte|First steps)$/ }));
        await waitFor(() => expect(checklist).toHaveTextContent(/(0 von 3 erledigt|0 of 3 done)/));
        await expect(canvas.queryByRole('link', { current: 'step' })).toBeNull();
        await expect(
            canvas.getAllByText(/^(Status konnte nicht geladen werden|Status could not be loaded)$/).length,
        ).toBe(3);
        await expect(canvas.queryByText(/(Einladungen?|invitations?) (offen|open)/)).toBeNull();
        await expect(canvas.getByRole('link', { name: /^(Beratungsstellen|Counselling centres)$/ })).toBeVisible();
    },
};

/** The Träger admin on a phone: hero action, checklist and tiles stack in one column. */
export const Phone390: Story = {
    ...TraegerAdmin,
    globals: { viewport: { value: 'phone', isRotated: false } },
    play: async ({ canvas }) => {
        await visible(() => canvas.getByRole('banner'));
        await visible(() => canvas.getByRole('link', { current: 'step' }));
        await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    },
};

/**
 * 200 % text on a 390px phone (ORISO-Admin#1742): the video card title and the statistics tile header
 * ("Alle Zahlen") wrap inside the column instead of making the page scroll sideways.
 */
export const Phone390Text200: Story = {
    ...TraegerAdmin,
    globals: PHONE_TEXT_200_GLOBALS,
    play: async ({ canvas, canvasElement }) => {
        await visible(() => canvas.getByRole('banner'));
        await visible(() => canvas.getByRole('region', { name: /^(Einführungsvideo|Introduction video)$/ }));
        await expectRootTextAt200();
        await expect(horizontalOverflow(canvasElement)).toEqual([]);
        // The "Platzhalter · ca. 3 Min." badge sits below the placeholder text, not on top of it.
        const text = canvas.getByText(/^(Das Video folgt in Kürze|The video is coming soon)/).getBoundingClientRect();
        const caption = canvas.getByText(/^(Platzhalter|Placeholder)/).getBoundingClientRect();
        await expect(caption.top).toBeGreaterThanOrEqual(text.bottom);
    },
};

/** An add-on with an entry of its own in the navigation (`admin.navigation`) gets a tile too. */
export const AddonTool: Story = {
    parameters: {
        msw: {
            handlers: [
                http.get('*/service/addons/registry', () =>
                    HttpResponse.json({
                        contract: 'oriso-addon/v1',
                        addons: [
                            {
                                name: 'befragungen',
                                version: '1.0.0',
                                entry: '/service/addons/befragungen/ui/entry.js',
                                apiBase: '/service/addons/befragungen/api',
                                apps: [
                                    {
                                        id: 'editor',
                                        title: { de: 'Befragungen', en: 'Surveys' },
                                        description: { de: 'Fragebögen bauen', en: 'Build questionnaires' },
                                        slots: ['admin.navigation'],
                                    },
                                ],
                            },
                        ],
                    }),
                ),
                ...BASE_HANDLERS,
                ...ownTenant('platform'),
                ...contactCoverageHandlers([]),
            ],
        },
    },
    decorators: [
        (Story) => {
            setStoryAuth([UserRole.TenantAdmin, UserRole.AgencyAdmin], 0);
            return withSeededAdminProviders(
                Story,
                seedFacts(0, { tenants: 1, agencies: 1, consultants: 1, 'invites-tenant': {}, 'invites-unit': {} }),
            );
        },
    ],
    play: async ({ canvas }) => {
        const title = await visible(() => canvas.getByRole('heading', { name: /^(Befragungen|Surveys)$/ }));
        await expect(title.closest('a')).toHaveAttribute('href', '/admin/addon-apps/befragungen/editor');
        await expect(canvas.getByText(/^(Fragebögen bauen|Build questionnaires)$/)).toBeVisible();
    },
};
