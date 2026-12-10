import type { ReactNode } from 'react';
import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import i18n from 'i18next';
import type { QueryClient } from '@tanstack/react-query';
import { http, HttpResponse, delay, type RequestHandler } from 'msw';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { CounselorData } from '../../../types/counselor';
import { UserRole } from '../../../enums/UserRole';
import { encodeUsername } from '../../../utils/encryptionHelpers';
import { setStoryAuth, withSeededAdminProviders } from '../../../utils/storybook/adminStoryDecorators';
import { horizontalOverflow } from '../../../utils/storybook/horizontalOverflow';
import { PHONE_TEXT_200_GLOBALS, expectRootTextAt200 } from '../../../utils/storybook/textScaleStory';
import { TENANT_DATA_KEY } from '../../../hooks/useTenantData.hook';
import { findPopup, popupsOf } from '../../../test/storyPopups';
import { UsersList } from './index';
import { SAVE_SORT_DELAY_MS } from '../../../hooks/useAdminListPreferences';
import { beginUserDiagnostic, observeUserDiagnosticRoute } from '../../../../scripts/story-user-diagnostic';

// GET .../service/users/consultants/search — HAL body: `{ total, _embedded: [...] }`.
const CONSULTANTS_ENDPOINT = '*/service/users/consultants/search';

const CONSULTANTS: CounselorData[] = [
    {
        id: 'c-1',
        key: 'c-1',
        firstname: 'Anna',
        lastname: 'Muster',
        email: 'anna.muster@example.org',
        username: 'amuster',
        active: true,
        absent: false,
        formalLanguage: true,
        gender: 'FEMALE',
        phone: '',
        agencies: [{ id: '101', name: 'Beratungsstelle Nord', postcode: '20095', city: 'Hamburg' }],
        agencyIds: ['101'],
        status: 'CREATED',
        tenantId: '1',
        tenantName: 'Demo-Mandant',
        updateDate: '2026-09-22T08:15:00',
        otherIdentityTypes: ['TENANT_ADMIN'],
    },
    {
        id: 'c-2',
        key: 'c-2',
        firstname: 'Ben',
        lastname: 'Beispiel',
        email: 'ben.beispiel@example.org',
        username: 'bbeispiel',
        active: false,
        absent: true,
        absenceMessage: 'Im Urlaub',
        formalLanguage: false,
        gender: 'MALE',
        phone: '',
        agencies: [{ id: '102', name: 'Jugendberatung Mitte', postcode: '10115', city: 'Berlin' }],
        agencyIds: ['102'],
        status: 'CREATED',
        tenantId: '1',
        tenantName: 'Demo-Mandant',
        updateDate: '2026-06-03T14:40:00',
    },
];

const consultantsResponse = (list: CounselorData[]) => HttpResponse.json({ total: list.length, _embedded: list });

const TENANTS_ENDPOINT = '*/service/tenantadmin/search';
const AGENCIES_ENDPOINT = '*/service/agencyadmin/agencies';
const PREFERENCES_ENDPOINT = '*/service/useradmin/list-preferences';

const TENANTS = [
    { id: 3, name: 'Caritas Hamburg' },
    { id: 7, name: 'Diakonie Berlin' },
];

const AGENCIES = [
    { id: 101, name: 'Beratungsstelle Nord', postcode: '20095', city: 'Hamburg', tenantId: 3 },
    { id: 102, name: 'Jugendberatung Mitte', postcode: '10115', city: 'Berlin', tenantId: 7 },
    { id: 103, name: 'Suchtberatung Süd', postcode: '80331', city: 'München', tenantId: 3 },
];

const halList = (list: object[]) => HttpResponse.json({ total: list.length, _embedded: list });

// Every story also answers the saved-sort and filter-list calls; its own handlers come first and win.
const DEFAULT_HANDLERS = [
    http.get(PREFERENCES_ENDPOINT, () => HttpResponse.json({ sorts: {} })),
    http.put(`${PREFERENCES_ENDPOINT}/sorts/:tab`, () => new HttpResponse(null, { status: 204 })),
    http.get(TENANTS_ENDPOINT, () => halList(TENANTS)),
    http.get(AGENCIES_ENDPOINT, () => halList(AGENCIES)),
];
const withDefaults = (handlers: RequestHandler[]) => [...handlers, ...DEFAULT_HANDLERS];

const DiagnosticRoute = ({ children }: { children: ReactNode }) => {
    const location = useLocation();
    const { typeOfUsers } = useParams();
    observeUserDiagnosticRoute(location.pathname, typeOfUsers);
    return children;
};

const meta = {
    title: 'Organisms/Pages/Users/UserManagement',
    component: UsersList,
    beforeEach: (context) => beginUserDiagnostic(context.name),
    parameters: { layout: 'fullscreen' },
    // A4 layout from 1280 up; the narrower stories below pick their own width.
    globals: { viewport: { value: 'desktop', isRotated: false } },
    decorators: [
        (Story, { parameters }) => {
            // Super-admin token so the create button + editable columns render.
            setStoryAuth([UserRole.AgencyAdmin, UserRole.TenantAdmin, UserRole.UserAdmin], 0);
            return withSeededAdminProviders(
                import.meta.env.VITE_ORISO_USER_SEQUENCE
                    ? () => (
                          <DiagnosticRoute>
                              <Story />
                          </DiagnosticRoute>
                      )
                    : Story,
                parameters.seedQueries,
            );
        },
    ],
} satisfies Meta<typeof UsersList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The consultants section with a populated, sortable table. */
export const Filled: Story = {
    parameters: {
        msw: { handlers: withDefaults([http.get(CONSULTANTS_ENDPOINT, () => consultantsResponse(CONSULTANTS))]) },
    },
};

/**
 * Real Pre-Dev data shapes: long agency and city names plus a consultant assigned to several
 * agencies. Guards the agency chips against mid-word clipping and the trailing identity columns
 * against being pushed out of sight (ORISO-Admin#99).
 */
export const LongAgencyNames: Story = {
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, () =>
                    consultantsResponse([
                        {
                            ...CONSULTANTS[0],
                            id: 'c-long',
                            key: 'c-long',
                            firstname: 'Shanzae',
                            lastname: 'Imran',
                            email: 'shanzaeimran2@example.org',
                            username: 'shanzae-consultant',
                            agencies: [
                                {
                                    id: '201',
                                    name: 'Codex PreDev E2E 20260625222629',
                                    postcode: '10115',
                                    city: 'Berlin-Charlottenburg-Wilmersdorf',
                                },
                            ],
                            agencyIds: ['201'],
                        },
                        {
                            ...CONSULTANTS[1],
                            id: 'c-multi',
                            key: 'c-multi',
                            firstname: 'Nikunj',
                            lastname: 'Consultant',
                            agencies: [
                                { id: '202', name: 'Caritas Agency 2', postcode: '13055', city: 'Berlin' },
                                {
                                    id: '203',
                                    name: 'Beratungsstelle für Familien und Alleinerziehende',
                                    postcode: '12345',
                                    city: 'Frankfurt am Main',
                                },
                            ],
                            agencyIds: ['202', '203'],
                        },
                    ]),
                ),
            ]),
        },
    },
};

/** No consultants yet — the table shows its empty state. */
export const Empty: Story = {
    parameters: { msw: { handlers: withDefaults([http.get(CONSULTANTS_ENDPOINT, () => consultantsResponse([]))]) } },
};

/** Request in flight — the table renders its loading spinner. */
export const Loading: Story = {
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, async () => {
                    await delay('infinite');
                    return consultantsResponse([]);
                }),
            ]),
        },
    },
};

let listRequests = 0;
let listRecovered = false;
/**
 * Backend failure (500): one error pop-up with a title and "Erneut versuchen"; the table keeps quiet text.
 * The retry asks again (a second request) and the people appear.
 */
export const Error: Story = {
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, () => {
                    listRequests += 1;
                    return listRecovered ? consultantsResponse(CONSULTANTS) : new HttpResponse(null, { status: 500 });
                }),
            ]),
        },
    },
    beforeEach: () => {
        listRequests = 0;
        listRecovered = false;
    },
    play: async ({ canvasElement }) => {
        const popup = await findPopup(canvasElement, 'Fehler beim Laden der Daten.', 'error');
        await expect(popup).toHaveTextContent('Benutzer');
        await expect(within(canvasElement).getByText('Dieser Bereich konnte nicht geladen werden.')).toBeVisible();
        const before = listRequests;
        listRecovered = true;
        await userEvent.click(within(popup).getByRole('button', { name: 'Erneut versuchen' }));
        await waitFor(() => expect(listRequests).toBeGreaterThan(before));
        await expect(await within(canvasElement).findByText(/Anna/)).toBeVisible();
        await waitFor(() => expect(popupsOf(canvasElement)).toHaveLength(0));
    },
};

// GET .../service/useradmin/tenantadmins/search — same HAL body; each admin carries its Träger.
const TENANT_ADMINS_ENDPOINT = '*/service/useradmin/tenantadmins/search';

const TENANT_ADMINS: CounselorData[] = [
    {
        ...CONSULTANTS[0],
        id: 'ta-1',
        tenantId: '3',
        tenantName: 'Caritas Hamburg',
        agencies: [],
        hasOtherIdentity: true,
    },
    { ...CONSULTANTS[1], id: 'ta-2', tenantId: '7', tenantName: 'Diakonie Berlin', agencies: [] },
];

const DiagnosticUsersList = () => {
    const location = useLocation();
    const { typeOfUsers } = useParams();
    observeUserDiagnosticRoute(location.pathname, typeOfUsers);
    return <UsersList />;
};

const onTenantAdminsTab = () => (
    <Routes location="/admin/users/tenant-admins">
        <Route
            path="/admin/users/:typeOfUsers"
            element={import.meta.env.VITE_ORISO_USER_SEQUENCE ? <DiagnosticUsersList /> : <UsersList />}
        />
    </Routes>
);

/** Träger-Admins tab seen by a platform admin: every row names its Träger. */
export const TenantAdminsForPlatformAdmin: Story = {
    render: onTenantAdminsTab,
    parameters: {
        msw: { handlers: withDefaults([http.get(TENANT_ADMINS_ENDPOINT, () => consultantsResponse(TENANT_ADMINS))]) },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const header = await canvas.findByRole('columnheader', { name: 'Träger' });
        await expect(header).toBeVisible();
        // Not clipped by the table's horizontal scroll at laptop width (ORISO-Admin#99).
        const scroller = header.closest('.ant-table-content, .ant-table-body') ?? canvasElement;
        await expect(header.getBoundingClientRect().right).toBeLessThanOrEqual(scroller.getBoundingClientRect().right);
        await expect(await canvas.findByText('Caritas Hamburg')).toBeVisible();
        await expect(canvas.getByText('Diakonie Berlin')).toBeVisible();
        await expect(canvasElement.querySelectorAll('[data-scope-chip="tenant"]')).toHaveLength(2);
    },
};

const STATISTICS_READERS_ENDPOINT = '*/service/useradmin/statisticsreaders/search';

const STATISTICS_READERS: CounselorData[] = [
    {
        ...CONSULTANTS[0],
        id: 'sr-1',
        key: 'sr-1',
        firstname: 'Sabine',
        lastname: 'Zahl',
        email: 'sabine.zahl@example.org',
        username: 'szahl',
        agencies: [],
        agencyIds: [],
        tenantId: '0',
        otherIdentityTypes: [],
    },
];

/**
 * Statistik-Leser·innen tab (ORISO-UserService#1666), platform admins only: read-only statistics
 * accounts, no Träger column, create/edit/delete like the platform admins.
 */
export const StatisticsReadersForPlatformAdmin: Story = {
    render: () => (
        <Routes location="/admin/users/statistics-readers">
            <Route path="/admin/users/:typeOfUsers" element={<UsersList />} />
        </Routes>
    ),
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(STATISTICS_READERS_ENDPOINT, () => consultantsResponse(STATISTICS_READERS)),
            ]),
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(await canvas.findByText('sabine.zahl@example.org')).toBeVisible();
        await expect(canvas.queryByRole('columnheader', { name: 'Träger' })).toBeNull();
    },
};

/** The same tab for a Träger admin: only their own Träger, so no Träger column. */
export const TenantAdminsForTraegerAdmin: Story = {
    render: onTenantAdminsTab,
    decorators: [
        (Story) => {
            setStoryAuth([UserRole.TenantAdmin, UserRole.UserAdmin], 3);
            return <Story />;
        },
    ],
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(TENANT_ADMINS_ENDPOINT, () => consultantsResponse(TENANT_ADMINS.slice(0, 1))),
            ]),
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(await canvas.findByText(/Muster/)).toBeVisible();
        await expect(canvas.queryByRole('columnheader', { name: 'Träger' })).toBeNull();
    },
};

/**
 * A server that cannot sort by "Zuletzt aktualisiert" answers 400; the rows then come sorted by
 * first name. The arrow moves to "Vorname" and a notice says so, instead of a silent mismatch.
 */
export const SortRejectedByServer: Story = {
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, ({ request }) =>
                    new URL(request.url).searchParams.get('field') === 'FIRSTNAME'
                        ? consultantsResponse(CONSULTANTS)
                        : new HttpResponse(null, { status: 400 }),
                ),
            ]),
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        // The rejected sort is an event: one warning pop-up titled "Benutzer", nothing that shifts the table.
        const popup = await findPopup(canvasElement, 'Diese Sortierung ist hier nicht möglich', 'warning');
        await expect(popup).toHaveTextContent('Vorname');
        await expect(popup).toHaveTextContent('Benutzer');
        await expect(canvas.getByRole('columnheader', { name: /Vorname/ })).toHaveAttribute('aria-sort', 'ascending');
        await expect(canvas.getByRole('columnheader', { name: /Zuletzt aktualisiert/ })).not.toHaveAttribute(
            'aria-sort',
            'descending',
        );
    },
};

// ---- One story per users-hub tab: the same people, and edit/delete lead where they always did.

const AGENCY_ADMINS_ENDPOINT = '*/service/useradmin/agencyadmins/search';

const PLATFORM_ADMINS: CounselorData[] = [
    { ...CONSULTANTS[0], id: 'pa-1', tenantId: '0', tenantName: '', agencies: [] },
    { ...CONSULTANTS[1], id: 'pa-2', tenantId: '0', tenantName: '', agencies: [] },
];

const EditTarget = () => <p data-testid="edit-target">{useLocation().pathname}</p>;

const onTab = (tab: string) => () =>
    (
        <Routes>
            <Route path="/" element={<Navigate to={`/admin/users/${tab}`} replace />} />
            <Route
                path="/admin/users/:typeOfUsers"
                element={import.meta.env.VITE_ORISO_USER_SEQUENCE ? <DiagnosticUsersList /> : <UsersList />}
            />
            <Route path="*" element={<EditTarget />} />
        </Routes>
    );

const rowOf = async (canvasElement: HTMLElement, lastname: string) => {
    const cell = await within(canvasElement).findByText(new RegExp(lastname));
    return cell.closest('tr') as HTMLElement;
};

// The last two buttons of a row are edit and delete, in the old and the new table alike.
const rowButtons = (row: HTMLElement) => within(row).getAllByRole('button').slice(-2);

const expectPeople = async (canvasElement: HTMLElement) => {
    await rowOf(canvasElement, 'Muster');
    await expect(within(canvasElement).getByText(/Beispiel/)).toBeVisible();
};

// Username and the "Auch …" mark live in the person cell; there is no separate column for them.
const expectPersonCell = async (canvasElement: HTMLElement, alsoLabel?: string) => {
    const row = await rowOf(canvasElement, 'Muster');
    await expect(within(row).getByText('@amuster')).toBeVisible();
    await expect(within(row).getByRole('button', { name: 'E-Mail von Anna Muster kopieren' })).toBeVisible();
    await expect(within(canvasElement).queryByRole('columnheader', { name: /^Auch / })).toBeNull();
    if (alsoLabel) {
        await expect(within(row).getByText(alsoLabel).parentElement).toBe(
            within(row).getByText('Anna Muster').parentElement,
        );
    } else {
        await expect(within(row).queryByText(/^Auch /)).toBeNull();
    }
};

const expectEditGoesTo = async (canvasElement: HTMLElement, path: string) => {
    const [edit] = rowButtons(await rowOf(canvasElement, 'Muster'));
    await userEvent.click(edit);
    await expect(await within(canvasElement).findByTestId('edit-target')).toHaveTextContent(path);
};

const expectDeleteDialog = async (canvasElement: HTMLElement, title: RegExp) => {
    const [, remove] = rowButtons(await rowOf(canvasElement, 'Muster'));
    await userEvent.click(remove);
    await expect(await within(canvasElement.ownerDocument.body).findByRole('dialog')).toHaveTextContent(title);
};

export const ConsultantsTab: Story = {
    render: onTab('consultants'),
    parameters: {
        msw: { handlers: withDefaults([http.get(CONSULTANTS_ENDPOINT, () => consultantsResponse(CONSULTANTS))]) },
    },
    play: async ({ canvasElement, step }) => {
        await expectPeople(canvasElement);
        const canvas = within(canvasElement);
        await step('status as words, centre as chip with PLZ and Ort', async () => {
            await expect(canvas.getByText('Aktiv')).toBeVisible();
            const lockedRow = await rowOf(canvasElement, 'Beispiel');
            await expect(within(lockedRow).getByText('Inaktiv')).toBeVisible();
            await expect(within(lockedRow).queryByText('Abwesend')).toBeNull();
            await expect(canvas.getByText('20095 Hamburg')).toBeVisible();
        });
        await step('arrows only where the server sorts; newest first by default', async () => {
            await expect(canvas.getByRole('columnheader', { name: /Zuletzt aktualisiert/ })).toHaveAttribute(
                'aria-sort',
                'descending',
            );
            await expect(canvas.getByRole('columnheader', { name: /^Name/ })).toHaveAttribute('aria-sort', 'none');
            await expect(canvas.getByRole('columnheader', { name: 'Beratungsstellen' })).not.toHaveAttribute(
                'aria-sort',
            );
            await expect(canvas.getByRole('columnheader', { name: 'Status' })).not.toHaveAttribute('aria-sort');
        });
        await step('person cell: @username, copy, "Auch Träger-Admin" next to the name', () =>
            expectPersonCell(canvasElement, 'Auch Träger-Admin'),
        );
        await step('"Zu Einladungen" leads to the Links section', async () => {
            await expect(canvas.getByRole('link', { name: 'Zu Einladungen' })).toHaveAttribute('href', '/admin/links');
        });
        await step('delete asks with the counsellor dialog', () =>
            expectDeleteDialog(canvasElement, /Berater wirklich löschen/),
        );
    },
};

/**
 * 200 % text on a 390px phone (ORISO-Admin#1742): "Zu Einladungen" and "+ Neu" wrap below the
 * search and stay on screen. Before, the toolbar kept them in one row and the list scrolled sideways.
 */
export const ConsultantsTabText200Phone: Story = {
    render: ConsultantsTab.render,
    parameters: ConsultantsTab.parameters,
    globals: PHONE_TEXT_200_GLOBALS,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(await canvas.findByRole('link', { name: 'Zu Einladungen' })).toBeVisible();
        await expectRootTextAt200();
        await expect(horizontalOverflow(canvasElement)).toEqual([]);
    },
};

export const ConsultantsTabEdit: Story = {
    ...ConsultantsTab,
    play: ({ canvasElement }) => expectEditGoesTo(canvasElement, '/admin/users/consultants/c-1'),
};

const AGENCY_ADMINS = CONSULTANTS.map((admin, index) => ({ ...admin, id: `aa-${index + 1}` }));

export const AgencyAdminsTab: Story = {
    render: onTab('agency-admins'),
    parameters: {
        msw: { handlers: withDefaults([http.get(AGENCY_ADMINS_ENDPOINT, () => consultantsResponse(AGENCY_ADMINS))]) },
    },
    play: async ({ canvasElement, step }) => {
        await expectPeople(canvasElement);
        await step('delete asks with the counsellor dialog', () =>
            expectDeleteDialog(canvasElement, /Berater wirklich löschen/),
        );
    },
};

export const AgencyAdminsTabEdit: Story = {
    ...AgencyAdminsTab,
    play: ({ canvasElement }) => expectEditGoesTo(canvasElement, '/admin/users/agency-admins/aa-1'),
};

export const TenantAdminsTab: Story = {
    render: onTab('tenant-admins'),
    parameters: {
        msw: { handlers: withDefaults([http.get(TENANT_ADMINS_ENDPOINT, () => consultantsResponse(TENANT_ADMINS))]) },
    },
    play: async ({ canvasElement, step }) => {
        await expectPeople(canvasElement);
        await step('person cell with "Auch Berater*in"', () => expectPersonCell(canvasElement, 'Auch Berater*in'));
        await step('delete asks with the admin dialog', () =>
            expectDeleteDialog(canvasElement, /Möchten Sie Anna Muster wirklich löschen/),
        );
    },
};

export const TenantAdminsTabEdit: Story = {
    ...TenantAdminsTab,
    play: ({ canvasElement }) => expectEditGoesTo(canvasElement, '/admin/users/tenant-admins/ta-1'),
};

export const PlatformAdminsTab: Story = {
    render: onTab('platform-admins'),
    parameters: {
        msw: { handlers: withDefaults([http.get(TENANT_ADMINS_ENDPOINT, () => consultantsResponse(PLATFORM_ADMINS))]) },
    },
    play: async ({ canvasElement, step }) => {
        await expectPeople(canvasElement);
        await step('same person cell and status chips as the other tabs', async () => {
            await expectPersonCell(canvasElement);
            const row = await rowOf(canvasElement, 'Muster');
            await expect(row.querySelector('[data-status] svg')).not.toBeNull();
        });
        await step('delete confirmation identifies the platform admin', () =>
            expectDeleteDialog(canvasElement, /Plattform-Admin Anna Muster löschen\?/),
        );
    },
};

export const PlatformAdminsTabEdit: Story = {
    ...PlatformAdminsTab,
    play: ({ canvasElement }) => expectEditGoesTo(canvasElement, '/admin/users/platform-admins/pa-1'),
};

/** Several centres: the first shows in the row, the rest and the topics per centre on expand. */
export const ConsultantWithSeveralCentres: Story = {
    render: onTab('consultants'),
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, () =>
                    consultantsResponse([
                        {
                            ...CONSULTANTS[0],
                            topics: [
                                { id: 1, name: 'Schulden' },
                                { id: 2, name: 'Sucht' },
                            ] as CounselorData['topics'],
                            agencies: [
                                {
                                    id: '101',
                                    name: 'Beratungsstelle Nord',
                                    postcode: '20095',
                                    city: 'Hamburg',
                                    topics: [{ id: 1, name: 'Schulden' }],
                                },
                                {
                                    id: '102',
                                    name: 'Suchtberatung Süd',
                                    postcode: '80331',
                                    city: 'München',
                                    topics: [
                                        { id: 2, name: 'Sucht' },
                                        { id: 3, name: 'Familie' },
                                    ],
                                },
                            ] as CounselorData['agencies'],
                        },
                    ]),
                ),
            ]),
        },
    },
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        await expect(await canvas.findByText('20095 Hamburg')).toBeVisible();
        await expect(canvas.queryByText('80331 München')).toBeNull();

        const toggle = canvas.getByRole('button', { name: 'Beratungsstellen von Anna Muster anzeigen' });
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await user.click(toggle);
        const details = await canvas.findByRole('list', { name: /Beratungsstellen von Anna Muster/ });
        await expect(toggle).toHaveAttribute('aria-controls', details.id);
        await expect(toggle).toHaveAccessibleName('Beratungsstellen von Anna Muster ausblenden');
        const centres = within(details).getAllByRole('listitem');
        await expect(centres).toHaveLength(2);
        await expect(centres[0]).toHaveTextContent(/Beratungsstelle Nord.*Schulden/);
        await expect(centres[1]).toHaveTextContent(/Suchtberatung Süd.*Sucht/);
        await expect(centres[1]).not.toHaveTextContent('Familie');
    },
};

/** The Träger tab keeps its own AntD table (name, subdomain, ID, counsellors, actions). */
export const TenantsTab: Story = {
    render: onTab('tenants'),
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get('*/service/tenantadmin/search', () =>
                    HttpResponse.json({
                        total: 1,
                        _embedded: [{ id: 7, name: 'Caritas Nord', subdomain: 'nord', beraterCount: 12 }],
                    }),
                ),
            ]),
        },
    },
    play: async ({ canvasElement }) => {
        const row = await rowOf(canvasElement, 'Caritas Nord');
        await expect(within(row).getByText('12')).toBeVisible();
        await expect(within(row).getByRole('link', { name: /nord/ })).toBeVisible();
        await expect(within(row).queryByText(/^@/)).toBeNull();
    },
};

/** Legacy rows still carry the RC-era Base32 username (`enc.…`); the cell shows it decoded. */
export const LegacyEncodedUsername: Story = {
    render: onTab('consultants'),
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, () =>
                    consultantsResponse([{ ...CONSULTANTS[0], username: encodeUsername('lmeier') }]),
                ),
            ]),
        },
    },
    play: async ({ canvasElement }) => {
        const row = await rowOf(canvasElement, 'Muster');
        await expect(within(row).getByText('@lmeier')).toBeVisible();
        await expect(within(row).queryByText(/enc\./)).toBeNull();
    },
};

/** The name column sorts by Nachname, Vorname or E-Mail; the pill says which. */
export const SortNameByEmail: Story = {
    render: onTab('consultants'),
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, ({ request }) => {
                    const field = new URL(request.url).searchParams.get('field');
                    return consultantsResponse(field === 'EMAIL' ? [...CONSULTANTS].reverse() : CONSULTANTS);
                }),
            ]),
        },
    },
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        const body = within(canvasElement.ownerDocument.body);
        await rowOf(canvasElement, 'Muster');
        await user.click(canvas.getByRole('button', { name: /Name nach/ }));
        await user.click(await body.findByRole('menuitemradio', { name: 'E-Mail' }));

        const nameHeader = canvas.getByRole('columnheader', { name: /^Name/ });
        await expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
        await expect(within(nameHeader).getByRole('button', { name: /Name nach E-Mail/ })).toBeVisible();
        await waitFor(() => expect(canvas.getAllByRole('row')[1]).toHaveTextContent('Ben Beispiel'));
    },
};

// Three counsellors on the server; the search narrows the list to one.
const LICENSED = [...CONSULTANTS, { ...CONSULTANTS[1], id: 'c-3', key: 'c-3', firstname: 'Clara', lastname: 'Dritte' }];
const licensedSearch = http.get(CONSULTANTS_ENDPOINT, ({ request }) => {
    const params = new URL(request.url).searchParams;
    const query = params.get('query') ?? '*';
    const hits = query === '*' ? LICENSED : LICENSED.filter((person) => person.lastname.includes(query));
    return HttpResponse.json({ total: hits.length, _embedded: hits.slice(0, Number(params.get('perPage') ?? 10)) });
});

/** The licence counts every counsellor: a search does not lower "3/3" or unlock "Neu" at the limit. */
export const LicenceLimitIgnoresSearch: Story = {
    render: onTab('consultants'),
    parameters: {
        // The search comes from the admin search (⌘K) as ?q=; the list has no search field of its own.
        route: '/admin/users/consultants?q=Muster',
        msw: { handlers: withDefaults([licensedSearch]) },
        seedQueries: (client: QueryClient) => {
            client.setQueryDefaults([TENANT_DATA_KEY], { staleTime: Infinity });
            client.setQueryData([TENANT_DATA_KEY, 0], { id: 1, licensing: { allowedNumberOfUsers: 3 } });
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await rowOf(canvasElement, 'Muster');
        await expect(canvas.queryByText('Ben Beispiel')).toBeNull();
        await expect(canvas.getByTestId('list-search-bar')).toHaveTextContent('„Muster“');
        await expect(await canvas.findByText(/^3\/3 Berater/)).toBeVisible();
        await expect(canvas.getByRole('button', { name: /Neu/ })).toBeDisabled();
    },
};

// ---- Narrower screens: 1024–1279 fold Träger and Stellen into one column, 834 folds actions into ⋯, 390 shows cards.

const WIDTHS = {
    viewport: {
        options: {
            laptop1024: { name: 'Laptop 1024', styles: { width: '1024px', height: '800px' } },
            tablet960: { name: 'Tablet 960', styles: { width: '960px', height: '1112px' } },
            tablet834: { name: 'iPad portrait 834', styles: { width: '834px', height: '1112px' } },
        },
    },
};

// The app's sidebar rail takes 128px from 768px up; the story has no shell, so it leaves the room.
const withSidebarRail: Decorator = (Story) => (
    <div style={{ paddingLeft: 128 }}>
        <Story />
    </div>
);

// Neither the page nor the table itself may scroll sideways.
const noSideScroll = async (canvasElement: HTMLElement) => {
    const root = canvasElement.ownerDocument.documentElement;
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    const scroller = canvasElement.querySelector('table')?.parentElement;
    if (scroller) await expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth);
};

export const ConsultantsTabAt1024: Story = {
    render: onTab('consultants'),
    parameters: {
        ...WIDTHS,
        msw: { handlers: withDefaults([http.get(CONSULTANTS_ENDPOINT, () => consultantsResponse(CONSULTANTS))]) },
    },
    globals: { viewport: { value: 'laptop1024', isRotated: false } },
    decorators: [withSidebarRail],
    play: async ({ canvasElement }) => {
        const row = await rowOf(canvasElement, 'Muster');
        await expect(within(canvasElement).getByRole('columnheader', { name: /Zuletzt aktualisiert/ })).toBeVisible();
        await expect(within(row).getByRole('button', { name: 'Anna Muster bearbeiten' })).toBeVisible();
        await noSideScroll(canvasElement);
    },
};

/** From 1280 up the full layout: Träger and Stellen in their own columns, actions as buttons. */
export const ConsultantsTabAt1280: Story = {
    ...ConsultantsTabAt1024,
    globals: { viewport: { value: 'laptop', isRotated: false } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const row = await rowOf(canvasElement, 'Muster');
        await expect(canvas.getByRole('columnheader', { name: 'Träger' })).toBeVisible();
        await expect(canvas.getByRole('columnheader', { name: 'Beratungsstellen' })).toBeVisible();
        await expect(canvas.getByRole('columnheader', { name: /Zuletzt aktualisiert/ })).toBeVisible();
        await expect(within(row).getByText('@amuster')).toBeVisible();
        await expect(within(row).getByRole('button', { name: 'Anna Muster löschen' })).toBeVisible();
        await noSideScroll(canvasElement);
    },
};

/** Keeps the table as narrow as these stories test it, whatever else the window has room for. */
const withContentWidth =
    (width: number): Decorator =>
    (Story) =>
        (
            <div style={{ width, maxWidth: '100%' }}>
                <Story />
            </div>
        );

export const ConsultantsTabAt960: Story = {
    render: onTab('consultants'),
    parameters: {
        ...WIDTHS,
        msw: { handlers: withDefaults([http.get(CONSULTANTS_ENDPOINT, () => consultantsResponse(CONSULTANTS))]) },
    },
    globals: { viewport: { value: 'tablet960', isRotated: false } },
    decorators: [withContentWidth(712), withSidebarRail],
    play: async ({ canvasElement, step, userEvent: user }) => {
        const canvas = within(canvasElement);
        const body = within(canvasElement.ownerDocument.body);
        const row = await rowOf(canvasElement, 'Muster');

        await step('three columns plus the ⋯ menu', async () => {
            const headers = canvas.getAllByRole('columnheader').map((header) => header.textContent ?? '');
            await expect(headers.filter(Boolean)).toHaveLength(3);
            await expect(canvas.queryByRole('columnheader', { name: /^Zuletzt aktualisiert/ })).toBeNull();
            await expect(within(row).getByText('20095 Hamburg')).toBeVisible();
            await expect(within(row).getByText('Aktiv')).toBeVisible();
            await noSideScroll(canvasElement);
        });

        await step('account types never scroll: the active tab is in the bar, the rest behind „Mehr“', async () => {
            // #1374: tabs that do not fit move behind „Mehr (n)“ instead of scrolling.
            const active = canvas.getAllByRole('tab').find((tab) => tab.getAttribute('aria-selected') === 'true');
            await expect(active).toBeDefined();
            const tablist = active!.closest('[role="tablist"]') as HTMLElement;
            const bar = tablist.closest('[data-admin-subnav]') as HTMLElement;
            await waitFor(() => {
                const barRect = bar.getBoundingClientRect();
                const tabRect = active!.getBoundingClientRect();
                expect(tablist.scrollWidth).toBeLessThanOrEqual(tablist.clientWidth + 1);
                expect(tabRect.left).toBeGreaterThanOrEqual(barRect.left - 1);
                expect(tabRect.right).toBeLessThanOrEqual(barRect.right + 1);
            });
            // 664px of bar: the selected Beratende stays in the bar next to Plattform and Träger Admins;
            // Beratungsstellen Admins, Ratsuchende (ORISO-Admin#1521) and the platform-only
            // Statistik-Leser·innen (ORISO-UserService#1666, listed last) move behind „Mehr“.
            await expect(active).toHaveTextContent('Beratende');
            await expect(canvas.getByRole('tab', { name: 'Träger Admins' })).toBeVisible();
            await expect(canvas.queryByRole('tab', { name: 'Beratungsstellen Admins' })).toBeNull();
            await expect(canvas.queryByRole('tab', { name: 'Ratsuchende' })).toBeNull();
            await expect(canvas.queryByRole('tab', { name: 'Statistik-Leser·innen' })).toBeNull();
            const more = within(bar).getByRole('button', { name: 'Mehr (3)' });
            await expect(tablist).not.toContainElement(more);
            await expect(more.getBoundingClientRect().right).toBeLessThanOrEqual(bar.getBoundingClientRect().right + 1);
            await noSideScroll(canvasElement);
        });

        await step('⋯ opens the row menu; Bearbeiten goes where it always did', async () => {
            await user.click(within(row).getByRole('button', { name: 'Weitere Aktionen für Anna Muster' }));
            const menu = await body.findByRole('menu');
            // The menu fades in.
            await waitFor(() => expect(within(menu).getByRole('menuitem', { name: 'Löschen' })).toBeVisible());
            await user.click(within(menu).getByRole('menuitem', { name: 'Bearbeiten' }));
            await expect(await canvas.findByTestId('edit-target')).toHaveTextContent('/admin/users/consultants/c-1');
        });
    },
};

/** 768–1023 hides the date column; the name pill then shows and offers "Zuletzt aktualisiert". */
export const ConsultantsTabAt960SortedByDate: Story = {
    ...ConsultantsTabAt960,
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        const body = within(canvasElement.ownerDocument.body);
        await rowOf(canvasElement, 'Muster');
        // Default order is "last updated, newest first".
        const pill = canvas.getByRole('button', {
            name: 'Sortiert nach Zuletzt aktualisiert neueste zuerst',
        });
        await user.click(pill);
        await expect(await body.findByRole('menuitemradio', { name: 'Zuletzt aktualisiert' })).toHaveAttribute(
            'aria-checked',
            'true',
        );
        await user.click(body.getByRole('menuitemradio', { name: 'Vorname' }));
        await expect(await canvas.findByRole('button', { name: /Name nach Vorname/ })).toBeVisible();

        await user.click(canvas.getByRole('button', { name: /Name nach Vorname/ }));
        await user.click(await body.findByRole('menuitemradio', { name: 'Zuletzt aktualisiert' }));
        const datePill = await canvas.findByRole('button', {
            name: 'Sortiert nach Zuletzt aktualisiert neueste zuerst',
        });
        await expect(datePill).toBeVisible();
        const nameHeader = canvas.getByRole('columnheader', { name: /^Name/ });
        await expect(datePill.getBoundingClientRect().right).toBeLessThanOrEqual(
            nameHeader.getBoundingClientRect().right,
        );
    },
};

export const ConsultantsTabAt960SortedByOldestUpdate: Story = {
    ...ConsultantsTabAt960,
    parameters: {
        ...WIDTHS,
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, ({ request }) => {
                    const url = new URL(request.url);
                    return consultantsResponse(
                        url.searchParams.get('field') === 'UPDATE_DATE' && url.searchParams.get('order') === 'ASC'
                            ? [...CONSULTANTS].reverse()
                            : CONSULTANTS,
                    );
                }),
                http.get(PREFERENCES_ENDPOINT, () =>
                    HttpResponse.json({ sorts: { consultants: { field: 'UPDATE_DATE', order: 'ASC' } } }),
                ),
            ]),
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await rowOf(canvasElement, 'Muster');
        const bodyRows = canvas.getAllByRole('row').slice(1);
        await expect(within(bodyRows[0]).getByText(/Beispiel/)).toBeVisible();
        await expect(within(bodyRows[1]).getByText(/Muster/)).toBeVisible();
        const datePill = await canvas.findByRole('button', {
            name: 'Sortiert nach Zuletzt aktualisiert älteste zuerst',
        });
        await expect(datePill).toBeVisible();
        const nameHeader = canvas.getByRole('columnheader', { name: /^Name/ });
        await expect(datePill.getBoundingClientRect().right).toBeLessThanOrEqual(
            nameHeader.getBoundingClientRect().right,
        );
        await noSideScroll(canvasElement);
    },
};

/** Träger-Admins at 1280: Träger and subdomain in their own columns, still no sideways scroll. */
export const TenantAdminsTabAt1280: Story = {
    render: onTab('tenant-admins'),
    parameters: {
        ...WIDTHS,
        msw: {
            handlers: withDefaults([
                http.get(TENANT_ADMINS_ENDPOINT, () =>
                    consultantsResponse(
                        TENANT_ADMINS.map((admin) => ({ ...admin, tenantSubdomain: 'caritas-hamburg-nord' })),
                    ),
                ),
            ]),
        },
    },
    globals: { viewport: { value: 'laptop', isRotated: false } },
    decorators: [withSidebarRail],
    play: async ({ canvasElement }) => {
        const row = await rowOf(canvasElement, 'Muster');
        await expect(within(row).getByText('Auch Berater*in')).toBeVisible();
        await expect(within(row).getByRole('button', { name: 'Anna Muster löschen' })).toBeVisible();
        await noSideScroll(canvasElement);
    },
};

/** Plattform-Admins get the same person cell, chips and width bands as every other tab. */
export const PlatformAdminsTabAt1280: Story = {
    render: onTab('platform-admins'),
    parameters: {
        ...WIDTHS,
        msw: { handlers: withDefaults([http.get(TENANT_ADMINS_ENDPOINT, () => consultantsResponse(PLATFORM_ADMINS))]) },
    },
    globals: { viewport: { value: 'laptop', isRotated: false } },
    decorators: [withSidebarRail],
    play: async ({ canvasElement }) => {
        const row = await rowOf(canvasElement, 'Muster');
        await expect(within(row).getByText('@amuster')).toBeVisible();
        await expect(row.querySelector('[data-status] svg')).not.toBeNull();
        await expect(within(row).getByRole('button', { name: 'Anna Muster löschen' })).toBeVisible();
        await noSideScroll(canvasElement);
    },
};

export const PlatformAdminsTabAt960: Story = {
    ...PlatformAdminsTabAt1280,
    globals: { viewport: { value: 'tablet960', isRotated: false } },
    decorators: [withContentWidth(712), withSidebarRail],
    play: async ({ canvasElement }) => {
        const row = await rowOf(canvasElement, 'Muster');
        await expect(within(row).getByText('@amuster')).toBeVisible();
        await expect(within(row).getByRole('button', { name: 'Weitere Aktionen für Anna Muster' })).toBeVisible();
        await noSideScroll(canvasElement);
    },
};

const CLARA: CounselorData = {
    ...CONSULTANTS[0],
    id: 'c-3',
    key: 'c-3',
    firstname: 'Clara',
    lastname: 'Dritte',
    email: 'clara.dritte@example.org',
    updateDate: '2026-05-01T09:00:00',
};

// Page 2 repeats Ben, as a server does when a row moves between two requests.
const pagedConsultants = http.get(CONSULTANTS_ENDPOINT, ({ request }) =>
    HttpResponse.json(
        new URL(request.url).searchParams.get('page') === '2'
            ? { total: 3, _embedded: [CONSULTANTS[1], CLARA] }
            : { total: 3, _embedded: CONSULTANTS },
    ),
);

export const ConsultantsTabAt390: Story = {
    render: onTab('consultants'),
    parameters: { msw: { handlers: withDefaults([pagedConsultants]) } },
    globals: { viewport: { value: 'phone', isRotated: false } },
    play: async ({ canvasElement, step, userEvent: user }) => {
        const canvas = within(canvasElement);

        await step('one card per person, no table', async () => {
            await waitFor(() => expect(canvas.getAllByRole('article')).toHaveLength(2));
            await expect(canvas.queryByRole('table')).toBeNull();
            await expect(canvas.getByText('2 von 3')).toBeVisible();
            await noSideScroll(canvasElement);
        });

        await step('expand shows the details', async () => {
            await user.click(canvas.getByRole('button', { name: 'Details zu Anna Muster' }));
            const card = canvas.getByRole('article', { name: 'Anna Muster' });
            await expect(within(card).getByText('anna.muster@example.org')).toBeVisible();
            await expect(within(card).getByText('@amuster')).toBeVisible();
            await expect(within(card).getByText('Beratungsstelle Nord')).toBeVisible();
            await expect(within(card).getByText('Zuletzt aktualisiert')).toBeVisible();
        });

        await step('"Weitere laden" appends page 2 without repeating Ben', async () => {
            await user.click(canvas.getByRole('button', { name: 'Weitere laden' }));
            await waitFor(() => expect(canvas.getAllByRole('article')).toHaveLength(3));
            await expect(canvas.getAllByRole('article', { name: 'Ben Beispiel' })).toHaveLength(1);
            await expect(canvas.getByRole('article', { name: 'Clara Dritte' })).toBeVisible();
            await expect(canvas.getByText('3 von 3')).toBeVisible();
            await expect(canvas.getByRole('button', { name: 'Weitere laden' })).toBeDisabled();
        });
    },
};

// Server state for the delete story: the person is gone after DELETE.
let pagedPeople: CounselorData[] = [];
const PAGE_SIZE_2 = 2;
const deletablePaged = [
    http.get(CONSULTANTS_ENDPOINT, ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page') ?? '1');
        return HttpResponse.json({
            total: pagedPeople.length,
            _embedded: pagedPeople.slice((page - 1) * PAGE_SIZE_2, page * PAGE_SIZE_2),
        });
    }),
    http.delete('*/service/useradmin/consultants/:id', ({ params }) => {
        pagedPeople = pagedPeople.filter((person) => person.id !== params.id);
        return new HttpResponse(null, { status: 200 });
    }),
];

/** Phone: after "Weitere laden" a delete refetches the page; the card goes and the count follows. */
export const ConsultantsTabAt390DeleteAfterLoadMore: Story = {
    render: onTab('consultants'),
    parameters: { msw: { handlers: withDefaults(deletablePaged) } },
    globals: { viewport: { value: 'phone', isRotated: false } },
    beforeEach: () => {
        pagedPeople = [...CONSULTANTS, CLARA];
    },
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        const body = within(canvasElement.ownerDocument.body);
        await user.click(await canvas.findByRole('button', { name: 'Weitere laden' }));
        await waitFor(() => expect(canvas.getAllByRole('article')).toHaveLength(3));

        await user.click(canvas.getByRole('button', { name: 'Clara Dritte löschen' }));
        const dialog = await body.findByRole('dialog');
        await user.click(within(dialog).getByRole('button', { name: /Löschen/i }));

        await waitFor(() => expect(canvas.queryByRole('article', { name: 'Clara Dritte' })).toBeNull());
        await expect(canvas.getAllByRole('article')).toHaveLength(2);
        await expect(canvas.getByText('2 von 2')).toBeVisible();
    },
};

/** Legacy `enc.` usernames are decoded on the card too. */
export const ConsultantsTabAt390LegacyUsername: Story = {
    render: onTab('consultants'),
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, () =>
                    consultantsResponse([{ ...CONSULTANTS[0], username: encodeUsername('lmeier') }]),
                ),
            ]),
        },
    },
    globals: { viewport: { value: 'phone', isRotated: false } },
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        await user.click(await canvas.findByRole('button', { name: 'Details zu Anna Muster' }));
        const card = canvas.getByRole('article', { name: 'Anna Muster' });
        await expect(within(card).getByText('@lmeier')).toBeVisible();
        await expect(within(card).queryByText(/enc\./)).toBeNull();
    },
};

export const ConsultantsTabAt390Edit: Story = {
    ...ConsultantsTabAt390,
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        await user.click(await canvas.findByRole('button', { name: 'Anna Muster bearbeiten' }));
        await expect(await canvas.findByTestId('edit-target')).toHaveTextContent('/admin/users/consultants/c-1');
    },
};

// ---- Träger / BST filters and the saved sort (UserService #1263).

/** Records every search URL so a play function can read the params the table sent. */
const searchSpy = (endpoint: string, rows: CounselorData[] = CONSULTANTS, total = 25) => {
    const urls: URL[] = [];
    const handler = http.get(endpoint, ({ request }) => {
        urls.push(new URL(request.url));
        return HttpResponse.json({ total, _embedded: rows });
    });
    return { urls, handler, last: () => urls[urls.length - 1] };
};

/** The Träger and Beratungsstelle pickers fold out behind one "Filter" button (Admin#1510). */
const openFilters = async (canvasElement: HTMLElement) => {
    const toggle = within(canvasElement).getByRole('button', { name: /^Filter/ });
    if (toggle.getAttribute('aria-expanded') !== 'true') await userEvent.setup().click(toggle);
};

const pick = async (canvasElement: HTMLElement, label: string, option: RegExp) => {
    const user = userEvent.setup();
    await openFilters(canvasElement);
    await user.click(within(canvasElement).getByRole('combobox', { name: label }));
    await user.click(await within(canvasElement.ownerDocument.body).findByRole('option', { name: option }));
    await user.keyboard('{Escape}');
};

const platformConsultants = searchSpy(CONSULTANTS_ENDPOINT);

/** Platform admin on Beratende: Träger and centre filter narrow the search and show in the context bar. */
export const FilterByTraegerAndCentre: Story = {
    render: onTab('consultants'),
    parameters: { msw: { handlers: withDefaults([platformConsultants.handler]) } },
    globals: { viewport: { value: 'laptop', isRotated: false } },
    beforeEach: () => {
        platformConsultants.urls.length = 0;
    },
    play: async ({ canvasElement, step, userEvent: user }) => {
        const canvas = within(canvasElement);
        const spy = platformConsultants;
        await rowOf(canvasElement, 'Muster');

        await step('page 2 first, so the reset is visible', async () => {
            await user.click(canvas.getByRole('button', { name: 'Nächste Seite' }));
            await waitFor(() => expect(spy.last().searchParams.get('page')).toBe('2'));
        });

        await step('Träger filter sends tenantId and goes back to page 1', async () => {
            await pick(canvasElement, 'Träger', /Caritas Hamburg/);
            await waitFor(() => expect(spy.last().searchParams.get('tenantId')).toBe('3'));
            await expect(spy.last().searchParams.get('page')).toBe('1');
            await expect(canvas.getByRole('region', { name: /Gefiltert auf Träger/ })).toHaveTextContent(
                'Caritas Hamburg',
            );
        });

        await step('centre filter offers only that Träger’s centres and sends agencyId', async () => {
            await openFilters(canvasElement);
            await user.click(canvas.getByRole('combobox', { name: 'Beratungsstelle' }));
            const list = await within(canvasElement.ownerDocument.body).findByRole('listbox');
            await expect(within(list).getAllByRole('option')).toHaveLength(2);
            await user.keyboard('{Escape}');
            await pick(canvasElement, 'Beratungsstelle', /Suchtberatung Süd/);
            await waitFor(() => expect(spy.last().searchParams.get('agencyId')).toBe('103'));
            await expect(spy.last().searchParams.get('tenantId')).toBe('3');
            await expect(canvas.getByRole('region', { name: /Gefiltert auf Beratungsstelle/ })).toHaveTextContent(
                'Suchtberatung Süd',
            );
        });

        await step('clearing the Träger drops both params from the next search', async () => {
            await user.click(canvas.getByRole('button', { name: 'Alle Träger zeigen' }));
            await waitFor(() => expect(spy.last().searchParams.has('tenantId')).toBe(false));
            await expect(canvas.queryByRole('region', { name: /Gefiltert auf Träger/ })).toBeNull();
            await user.click(canvas.getByRole('button', { name: 'Alle Beratungsstellen zeigen' }));
            await waitFor(() => expect(spy.last().searchParams.has('agencyId')).toBe(false));
        });
    },
};

const tenantAdminSpy = searchSpy(TENANT_ADMINS_ENDPOINT, TENANT_ADMINS);

/** Träger-Admins tab: only the Träger filter; tenant admins belong to no centre. */
export const FilterTenantAdminsByTraeger: Story = {
    render: onTab('tenant-admins'),
    parameters: { msw: { handlers: withDefaults([tenantAdminSpy.handler]) } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await rowOf(canvasElement, 'Muster');
        await openFilters(canvasElement);
        await expect(canvas.queryByRole('combobox', { name: 'Beratungsstelle' })).toBeNull();
        await pick(canvasElement, 'Träger', /Diakonie Berlin/);
        await waitFor(() => expect(tenantAdminSpy.last().searchParams.get('tenantId')).toBe('7'));
    },
};

const chipSpy = searchSpy(CONSULTANTS_ENDPOINT);

/** A row's Träger and BST chips are labels, not filters: filtering lives behind the "Filter" button (Admin#1510). */
export const RowChipsAreNotFilters: Story = {
    render: onTab('consultants'),
    parameters: { msw: { handlers: withDefaults([chipSpy.handler]) } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const row = await rowOf(canvasElement, 'Muster');
        const chip = row.querySelector('[data-scope-chip="agency"]') as HTMLElement;
        await expect(chip).toHaveTextContent(/BST\s*101/);
        await expect(chip.closest('button, [role="button"]')).toBeNull();
        await userEvent.setup().click(chip);
        await expect(chipSpy.last().searchParams.get('agencyId')).toBeNull();
        await expect(canvas.queryByRole('region', { name: /Gefiltert auf Beratungsstelle/ })).toBeNull();
    },
};

/** Träger admin: no Träger filter (one Träger only), but the centres of their Träger. */
export const CentreFilterForTraegerAdmin: Story = {
    render: onTab('consultants'),
    decorators: [
        (Story) => {
            setStoryAuth([UserRole.TenantAdmin, UserRole.UserAdmin], 3);
            return <Story />;
        },
    ],
    parameters: {
        msw: { handlers: withDefaults([http.get(CONSULTANTS_ENDPOINT, () => consultantsResponse(CONSULTANTS))]) },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await rowOf(canvasElement, 'Muster');
        await openFilters(canvasElement);
        await expect(canvas.queryByRole('combobox', { name: 'Träger' })).toBeNull();
        await waitFor(() => expect(canvas.getByRole('combobox', { name: 'Beratungsstelle' })).toBeEnabled());
    },
};

const bstAuth: Decorator = (Story) => {
    setStoryAuth([UserRole.RestrictedAgencyAdmin, UserRole.UserAdmin], 3);
    return <Story />;
};

/** BST admin with two centres: the filter offers exactly those two. */
export const CentreFilterForBstAdmin: Story = {
    render: onTab('consultants'),
    decorators: [bstAuth],
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, () => consultantsResponse(CONSULTANTS)),
                http.get(AGENCIES_ENDPOINT, () => halList(AGENCIES.slice(0, 2))),
                http.get(PREFERENCES_ENDPOINT, () => HttpResponse.json({ sorts: {} })),
            ]),
        },
    },
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        await rowOf(canvasElement, 'Muster');
        await waitFor(() => openFilters(canvasElement));
        const input = await canvas.findByRole('combobox', { name: 'Beratungsstelle' });
        await waitFor(() => expect(input).toBeEnabled());
        await user.click(input);
        const list = await within(canvasElement.ownerDocument.body).findByRole('listbox');
        await expect(within(list).getAllByRole('option')).toHaveLength(2);
    },
};

/** BST admin with one centre: nothing to choose, so no "Filter" button and no centre picker (Admin#1510). */
export const CentreFilterForBstAdminWithOneCentre: Story = {
    ...CentreFilterForBstAdmin,
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, () => consultantsResponse(CONSULTANTS)),
                http.get(AGENCIES_ENDPOINT, () => halList(AGENCIES.slice(0, 1))),
                http.get(PREFERENCES_ENDPOINT, () => HttpResponse.json({ sorts: {} })),
            ]),
        },
    },
    play: async ({ canvasElement }) => {
        await rowOf(canvasElement, 'Muster');
        await waitFor(() => expect(within(canvasElement).queryByRole('button', { name: /^Filter/ })).toBeNull());
        await expect(within(canvasElement).queryByRole('combobox', { name: 'Beratungsstelle' })).toBeNull();
    },
};

/** Phone: a new filter replaces the loaded cards instead of appending to them. */
export const FilterResetsCardsAt390: Story = {
    render: onTab('consultants'),
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(CONSULTANTS_ENDPOINT, ({ request }) => {
                    const params = new URL(request.url).searchParams;
                    if (params.get('agencyId') === '102')
                        return HttpResponse.json({ total: 1, _embedded: [CONSULTANTS[1]] });
                    return HttpResponse.json(
                        params.get('page') === '2'
                            ? { total: 3, _embedded: [CLARA] }
                            : { total: 3, _embedded: CONSULTANTS },
                    );
                }),
            ]),
        },
    },
    globals: { viewport: { value: 'phone', isRotated: false } },
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        await waitFor(() => expect(canvas.getAllByRole('article')).toHaveLength(2));
        await user.click(canvas.getByRole('button', { name: 'Weitere laden' }));
        await waitFor(() => expect(canvas.getAllByRole('article')).toHaveLength(3));

        await pick(canvasElement, 'Beratungsstelle', /Jugendberatung Mitte/);
        await waitFor(() => expect(canvas.getAllByRole('article')).toHaveLength(1));
        await expect(canvas.getByRole('article', { name: 'Ben Beispiel' })).toBeVisible();
        await noSideScroll(canvasElement);
    },
};

const savedSortSpy = searchSpy(CONSULTANTS_ENDPOINT);

/** The saved sort of the tab is the first and only order the list asks for. */
export const SavedSortOnMount: Story = {
    render: onTab('consultants'),
    parameters: {
        msw: {
            handlers: withDefaults([
                savedSortSpy.handler,
                http.get(PREFERENCES_ENDPOINT, () =>
                    HttpResponse.json({ sorts: { consultants: { field: 'LASTNAME', order: 'DESC' } } }),
                ),
            ]),
        },
    },
    beforeEach: () => {
        savedSortSpy.urls.length = 0;
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await rowOf(canvasElement, 'Muster');
        await expect(canvas.getByRole('columnheader', { name: /^Name/ })).toHaveAttribute('aria-sort', 'descending');
        const orders = savedSortSpy.urls.map(
            (url) => `${url.searchParams.get('field')} ${url.searchParams.get('order')}`,
        );
        await expect(orders.length).toBeGreaterThan(0);
        await expect(new Set(orders)).toEqual(new Set(['LASTNAME DESC']));
    },
};

const savedBodies: { tab: string; body: unknown }[] = [];

/** A new sort is saved for the tab; the list keeps it without waiting for the server. */
export const SortChangeIsSaved: Story = {
    render: onTab('agency-admins'),
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(AGENCY_ADMINS_ENDPOINT, () => consultantsResponse(AGENCY_ADMINS)),
                http.get(PREFERENCES_ENDPOINT, () => HttpResponse.json({ sorts: {} })),
                http.put(`${PREFERENCES_ENDPOINT}/sorts/:tab`, async ({ request, params }) => {
                    savedBodies.push({ tab: String(params.tab), body: await request.json() });
                    return new HttpResponse(null, { status: 204 });
                }),
            ]),
        },
    },
    beforeEach: () => {
        savedBodies.length = 0;
    },
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        await rowOf(canvasElement, 'Muster');
        await user.click(within(canvas.getByRole('columnheader', { name: /^Name/ })).getAllByRole('button')[0]);
        await waitFor(() =>
            expect(savedBodies).toEqual([{ tab: 'agency-admins', body: { field: 'LASTNAME', order: 'ASC' } }]),
        );
        await expect(canvas.getByRole('columnheader', { name: /^Name/ })).toHaveAttribute('aria-sort', 'ascending');
    },
};

/** Two quick sort changes save once, with the last order. */
export const QuickSortChangesSaveOnce: Story = {
    ...SortChangeIsSaved,
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        await rowOf(canvasElement, 'Muster');
        const sortName = () =>
            user.click(within(canvas.getByRole('columnheader', { name: /^Name/ })).getAllByRole('button')[0]);
        await sortName();
        await sortName();
        await expect(canvas.getByRole('columnheader', { name: /^Name/ })).toHaveAttribute('aria-sort', 'descending');
        // Wait for the debounced save itself instead of a fixed 900 ms: on a loaded runner the two
        // clicks, the 500 ms debounce and the request together took longer, and the check ran on [].
        await waitFor(
            () => expect(savedBodies).toEqual([{ tab: 'agency-admins', body: { field: 'LASTNAME', order: 'DESC' } }]),
            { timeout: 3000 },
        );
        // Then one more debounce window: a second save would have arrived by now.
        await new Promise((resolve) => {
            setTimeout(resolve, SAVE_SORT_DELAY_MS + 200);
        });
        await expect(savedBodies).toHaveLength(1);
    },
};

const failedSaves = { count: 0 };

/** Saving fails: no error toast, the chosen order stays. */
export const SortSaveFails: Story = {
    ...SortChangeIsSaved,
    beforeEach: () => {
        failedSaves.count = 0;
    },
    parameters: {
        msw: {
            handlers: withDefaults([
                http.get(AGENCY_ADMINS_ENDPOINT, () => consultantsResponse(AGENCY_ADMINS)),
                http.get(PREFERENCES_ENDPOINT, () => HttpResponse.json({ sorts: {} })),
                http.put(`${PREFERENCES_ENDPOINT}/sorts/:tab`, () => {
                    failedSaves.count += 1;
                    return new HttpResponse(null, { status: 500 });
                }),
            ]),
        },
    },
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        await rowOf(canvasElement, 'Muster');
        await user.click(within(canvas.getByRole('columnheader', { name: /^Name/ })).getAllByRole('button')[0]);
        await expect(canvas.getByRole('columnheader', { name: /^Name/ })).toHaveAttribute('aria-sort', 'ascending');
        await waitFor(() => expect(failedSaves.count).toBe(1), { timeout: 2000 });
        // Give a toast the time to appear before asserting there is none.
        await new Promise((resolve) => {
            setTimeout(resolve, 300);
        });
        await expect(
            canvasElement.ownerDocument.querySelector('[data-testid="snackbar"][data-severity="error"]'),
        ).toBeNull();
    },
};

const fallbackSpy = searchSpy(CONSULTANTS_ENDPOINT);

/** Preferences answer 500: the list loads with the default order, nothing breaks. */
export const PreferencesUnavailable: Story = {
    render: onTab('consultants'),
    parameters: {
        msw: {
            handlers: withDefaults([
                fallbackSpy.handler,
                http.get(PREFERENCES_ENDPOINT, () => new HttpResponse(null, { status: 500 })),
            ]),
        },
    },
    beforeEach: () => {
        fallbackSpy.urls.length = 0;
    },
    play: async ({ canvasElement }) => {
        await rowOf(canvasElement, 'Muster');
        await expect(within(canvasElement).getByRole('columnheader', { name: /Zuletzt aktualisiert/ })).toHaveAttribute(
            'aria-sort',
            'descending',
        );
        await waitFor(() => expect(fallbackSpy.last().searchParams.get('field')).toBe('UPDATE_DATE'));
        await expect(fallbackSpy.last().searchParams.get('order')).toBe('DESC');
    },
};

/** A desktop viewport may still give this page only enough room for account cards. */
export const AccountsInNarrowDesktopContainer: Story = {
    render: onTab('consultants'),
    parameters: {
        msw: { handlers: withDefaults([http.get(CONSULTANTS_ENDPOINT, () => consultantsResponse(CONSULTANTS))]) },
    },
    globals: { viewport: { value: 'desktop', isRotated: false } },
    decorators: [
        (Story) => (
            <div style={{ width: 647, maxWidth: '100%' }}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await waitFor(() => expect(canvas.getAllByRole('article')).toHaveLength(2));
        await expect(canvas.queryByRole('table')).toBeNull();
        await expect(canvas.getByRole('button', { name: 'Anna Muster bearbeiten' })).toBeVisible();
        const container = canvas.getByTestId('account-list');
        await expect(container.clientWidth).toBeLessThan(600);
        await expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth);
        await noSideScroll(canvasElement);
    },
};

/** At the first table width the remaining columns must fit, with actions still reachable. */
export const AccountsAtCardBoundary: Story = {
    ...AccountsInNarrowDesktopContainer,
    decorators: [
        (Story) => (
            <div style={{ width: 648, maxWidth: '100%' }}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await waitFor(() => expect(canvas.getByRole('table')).toBeVisible());
        const container = canvas.getByTestId('account-list');
        await expect(container.clientWidth).toBe(600);
        await expect(canvas.queryByRole('article')).toBeNull();
        await expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth);
        await noSideScroll(canvasElement);
    },
};

export const AccountsOnTablet834: Story = {
    ...AccountsInNarrowDesktopContainer,
    parameters: { ...AccountsInNarrowDesktopContainer.parameters, ...WIDTHS },
    globals: { viewport: { value: 'tablet834', isRotated: false } },
    decorators: [withContentWidth(586), withSidebarRail],
};

const accountsBoundary = (width: number, columns: number): Story => ({
    ...AccountsInNarrowDesktopContainer,
    decorators: [
        (Story) => (
            <div style={{ width: width + 48, maxWidth: '100%' }}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await canvas.findByText('Anna Muster');
        await waitFor(() => expect(canvas.getAllByRole('columnheader')).toHaveLength(columns));
        const container = canvas.getByTestId('account-list');
        await expect(container.clientWidth).toBe(width);
        await expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth);
        await noSideScroll(canvasElement);
    },
});

export const AccountsAt727 = accountsBoundary(727, 4);
export const AccountsAt728 = accountsBoundary(728, 5);
export const AccountsAt983 = accountsBoundary(983, 5);
export const AccountsAt984 = accountsBoundary(984, 6);

// ---- The account toolbar: one Filter button and the actions, no search of its own (⌘K), also on phones.

const toolbarSpy = searchSpy(CONSULTANTS_ENDPOINT, CONSULTANTS, CONSULTANTS.length);
const toolbarLanguage = (language: 'de' | 'en') => async () => {
    const previous = i18n.language;
    toolbarSpy.urls.length = 0;
    await i18n.changeLanguage(language);
    return () => {
        i18n.changeLanguage(previous);
    };
};

const toolbarLabels = {
    de: {
        tenant: 'Träger',
        centre: 'Beratungsstelle',
        expand: 'Suche ausklappen',
        invitations: 'Zu Einladungen',
        create: 'Neu',
    },
    en: {
        tenant: 'Provider',
        centre: 'Counselling centre',
        expand: 'Expand search',
        invitations: 'Go to invitations',
        create: 'New',
    },
};

const toolbarPlay =
    (language: 'de' | 'en', phone = false): Story['play'] =>
    async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        const labels = toolbarLabels[language];
        await canvas.findByText('Anna Muster');
        // One search for the whole admin (⌘K): no search field of the list's own beside the Filter button.
        await expect(canvas.queryByRole('button', { name: labels.expand })).toBeNull();
        await expect(canvas.queryByRole('textbox')).toBeNull();
        const filter = canvas.getByRole('button', { name: /^Filter/ });
        const invitations = canvas.getByRole('link', { name: labels.invitations });
        await expect(invitations).toHaveAttribute('href', '/admin/links');
        await expect(canvas.getAllByRole('button', { name: new RegExp(`${labels.create}$`) })).toHaveLength(1);
        // Admin#1510: one "Filter" button; the pickers fold out below it.
        await expect(filter).toHaveAttribute('aria-expanded', 'false');
        await expect(canvas.queryByRole('combobox', { name: labels.tenant })).toBeNull();
        await user.click(filter);
        await expect(canvas.getByRole('combobox', { name: labels.tenant })).toBeVisible();
        await expect(canvas.getByRole('combobox', { name: labels.centre })).toBeVisible();
        if (phone) await noSideScroll(canvasElement);
        await pick(canvasElement, labels.centre, /Jugendberatung Mitte/);
        await waitFor(() => expect(toolbarSpy.last().searchParams.get('agencyId')).toBe('102'));
        await expect(filter).toHaveAccessibleName(/1/);
    };

/** Wide layout: one calm row; invitations is clearly navigation, not a send action. */
export const UnifiedToolbarDesktop: Story = {
    render: onTab('consultants'),
    parameters: { msw: { handlers: withDefaults([toolbarSpy.handler]) } },
    beforeEach: toolbarLanguage('de'),
    play: toolbarPlay('de'),
};

/** Phone: search, Träger and centres remain in the same locally scrollable row. */
export const UnifiedToolbarPhone390: Story = {
    ...UnifiedToolbarDesktop,
    globals: { viewport: { value: 'phone', isRotated: false } },
    play: toolbarPlay('de', true),
};

/** The smaller phone also covers the longer English navigation and filter labels. */
export const UnifiedToolbarPhone360English: Story = {
    ...UnifiedToolbarDesktop,
    globals: { viewport: { value: 'phoneSmall', isRotated: false } },
    beforeEach: toolbarLanguage('en'),
    play: toolbarPlay('en', true),
};

/** Träger admins keep only their centre filter; search and navigation remain available. */
export const UnifiedToolbarTraegerPhone390: Story = {
    ...CentreFilterForTraegerAdmin,
    globals: { viewport: { value: 'phone', isRotated: false } },
    beforeEach: toolbarLanguage('de'),
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        await canvas.findByText('Anna Muster');
        await expect(canvas.queryByRole('button', { name: 'Suche ausklappen' })).toBeNull();
        const filter = canvas.getByRole('button', { name: /^Filter/ });
        await user.click(filter);
        await expect(canvas.queryByRole('combobox', { name: 'Träger' })).toBeNull();
        await waitFor(() => expect(canvas.getByRole('combobox', { name: 'Beratungsstelle' })).toBeEnabled());
        await expect(canvas.getByRole('link', { name: 'Zu Einladungen' })).toHaveAttribute('href', '/admin/links');
        await noSideScroll(canvasElement);
    },
};

/** Follow the labelled link rather than creating or sending an invitation on the user list. */
export const UnifiedToolbarInvitationsNavigation: Story = {
    ...UnifiedToolbarDesktop,
    play: async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        await canvas.findByText('Anna Muster');
        await user.click(canvas.getByRole('link', { name: 'Zu Einladungen' }));
        await expect(await canvas.findByTestId('edit-target')).toHaveTextContent('/admin/links');
    },
};

const MANY_LONG_CENTRES = [
    { id: 201, tenantId: 3, name: 'Beratungsstelle für Kinder, Jugendliche und Familien Hamburg Nord' },
    { id: 202, tenantId: 3, name: 'Psychosoziale Beratung und Begleitung für Menschen in besonderen Lebenslagen' },
    { id: 203, tenantId: 3, name: 'Interkulturelle Familienberatung mit mehrsprachigen Beratungsangeboten' },
    { id: 204, tenantId: 3, name: 'Beratungsstelle für weitere Unterstützungsangebote und Lebensberatung' },
    { id: 205, tenantId: 3, name: 'Beratung für berufliche Orientierung und soziale Teilhabe Hamburg West' },
    { id: 206, tenantId: 3, name: 'Fachberatungsstelle für Gesundheit und psychosoziale Unterstützung' },
    { id: 207, tenantId: 3, name: 'Regionale Beratungsstelle für Eltern, Kinder und Jugendliche Süd' },
    { id: 208, tenantId: 3, name: 'Beratung und Vermittlung für Menschen mit vielfältigen Unterstützungsbedarfen' },
    { id: 209, tenantId: 3, name: 'Zusätzliche Beratungsstelle für weitere Unterstützungsangebote' },
];
const manyCentresSpy = searchSpy(CONSULTANTS_ENDPOINT, CONSULTANTS, CONSULTANTS.length);

const manyLongCentresPlay =
    (count: number): Story['play'] =>
    async ({ canvasElement, userEvent: user }) => {
        const canvas = within(canvasElement);
        await canvas.findByText('Anna Muster');
        await MANY_LONG_CENTRES.slice(0, count).reduce(
            (previous, centre) => previous.then(() => pick(canvasElement, 'Beratungsstelle', new RegExp(centre.name))),
            Promise.resolve(),
        );
        await waitFor(() =>
            expect(manyCentresSpy.last().searchParams.get('agencyId')).toBe(
                MANY_LONG_CENTRES.slice(0, count)
                    .map(({ id }) => id)
                    .join(','),
            ),
        );
        const input = canvas.getByRole('combobox', { name: 'Beratungsstelle' });
        await user.click(input);
        await user.type(input, 'Zusätzliche');
        await expect(input).toHaveValue('Zusätzliche');
        const inputBox = input.getBoundingClientRect();
        const field = input.closest('.MuiOutlinedInput-root') as HTMLElement;
        const fieldBox = field.getBoundingClientRect();
        await expect(inputBox.width).toBeGreaterThan(0);
        await expect(inputBox.left).toBeGreaterThanOrEqual(fieldBox.left);
        await expect(inputBox.right).toBeLessThanOrEqual(fieldBox.right);
        await expect(inputBox.bottom).toBeLessThanOrEqual(fieldBox.bottom);
        // Each visible remove icon must be a separate, reachable target, even with many selections.
        const removes = [...field.querySelectorAll('.MuiChip-deleteIcon')].map((icon) => icon.getBoundingClientRect());
        await Promise.all(
            removes.slice(1).map((remove, index) => expect(remove.left).toBeGreaterThanOrEqual(removes[index].right)),
        );
        await expect(
            await within(canvasElement.ownerDocument.body).findByRole('option', {
                name: /Zusätzliche Beratungsstelle/,
            }),
        ).toBeVisible();
        await user.clear(input);
        await user.keyboard('{Escape}{Backspace}');
        await waitFor(() =>
            expect(manyCentresSpy.last().searchParams.get('agencyId')).toBe(
                MANY_LONG_CENTRES.slice(0, count - 1)
                    .map(({ id }) => id)
                    .join(','),
            ),
        );
        await noSideScroll(canvasElement);
    };

/** A focused multiselect must still accept typing and deletion after three long selections. */
export const UnifiedToolbarManyLongCentresPhone390: Story = {
    ...UnifiedToolbarDesktop,
    globals: { viewport: { value: 'phone', isRotated: false } },
    parameters: {
        msw: {
            handlers: withDefaults([
                manyCentresSpy.handler,
                http.get(AGENCIES_ENDPOINT, () => halList(MANY_LONG_CENTRES)),
            ]),
        },
    },
    beforeEach: async () => {
        manyCentresSpy.urls.length = 0;
        return toolbarLanguage('de')();
    },
    play: manyLongCentresPlay(3),
};

/** Stress the same focused multiselect with eight long centre names. */
export const UnifiedToolbarEightLongCentresPhone390: Story = {
    ...UnifiedToolbarManyLongCentresPhone390,
    play: manyLongCentresPlay(8),
};

/** Room for the list's request chain (tenant, Träger, centres, saved sort, then search) on a slow runner. */
const LIST_LOADED = { timeout: 8000 };
const narrowedSpy = searchSpy(CONSULTANTS_ENDPOINT, [CONSULTANTS[0]], 1);
/**
 * One search for the whole admin: the account list has no search field of its own any more (it used
 * to sit beside the ⌘K search). ⌘K → "Alle Treffer in der Liste zeigen" opens it with `?q=`; the
 * Filter button and the actions stay.
 */
export const NarrowedBySearch: Story = {
    render: onTab('consultants'),
    parameters: {
        route: '/admin/users/consultants?q=Anna',
        msw: { handlers: withDefaults([narrowedSpy.handler]) },
    },
    // The spy is shared with the phone variant; each story checks only its own request.
    beforeEach: () => {
        narrowedSpy.urls.length = 0;
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        // Ready = the search was answered and the list (table or phone cards) is no longer busy. The search
        // waits for the saved sort, so it comes after a chain of mocked requests; on a busy runner that
        // chain outlasts findByText's 1 s default (Admin#1506). The name is then checked without waiting.
        await waitFor(() => {
            expect(narrowedSpy.urls).toHaveLength(1);
            expect(canvas.getByTestId('account-list').querySelector('[aria-busy="true"]')).toBeNull();
        }, LIST_LOADED);
        await expect(canvas.getByText('Anna Muster')).toBeVisible();
        await expect(narrowedSpy.last().searchParams.get('query')).toBe('Anna');
        await expect(canvas.queryByRole('textbox')).toBeNull();
        await expect(canvas.queryByRole('button', { name: 'Suche ausklappen' })).toBeNull();
        await expect(canvas.getByTestId('list-search-bar')).toHaveTextContent('„Anna“');
        await expect(canvas.getByRole('button', { name: /^Filter/ })).toBeVisible();
    },
};

export const NarrowedBySearchPhone: Story = {
    ...NarrowedBySearch,
    globals: { viewport: { value: 'phone', isRotated: false } },
};
