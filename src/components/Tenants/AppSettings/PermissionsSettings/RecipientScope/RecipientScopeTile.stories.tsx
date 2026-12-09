import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath the eslint node resolver can't see (resolves for tsc/Vite)
import { expect, userEvent, waitFor, within } from 'storybook/test';
import i18n from '../../../../../i18n';
import { findPopup } from '../../../../../test/storyPopups';
import { UserRole } from '../../../../../enums/UserRole';
import { setStoryAuth, withAdminProviders } from '../../../../../utils/storybook/adminStoryDecorators';
import type { RecipientScopePolicy } from '../../../../../types/permissionPolicy';
import { SuperAdminPermissionsSettings } from '../SuperAdminPermissionsSettings';
import { TenantPermissionsSettings } from '../TenantPermissionsSettings';

/**
 * ORISO-Admin#1215 — the real "Internal group chats" tile (containers, hooks and API modules)
 * against the TenantService contract of ORISO-TenantService#321, answered by MSW. The control
 * itself is in RecipientScopeControl.stories.tsx.
 */

type Level = 'platform' | 'tenant';

const CONTROLS = '*/service/tenantadmin/controls';
const TENANT_BY_ID = '*/service/tenantadmin/:id';
const TENANT_POLICIES = '*/service/tenantadmin/:id/permission-policies';
const TENANT_PUBLIC = '*/service/tenant/public/*';
const TENANT_PUBLIC_BY_ID = '*/service/tenant/:id';
const HANDOVER_REASON_POLICIES = '*/service/users/case-handover/reason-policies';

/** `scope` undefined = a backend that does not send the field yet. */
const handlers = (scope?: RecipientScopePolicy, { putFails = false } = {}) => {
    const withScope = (body: object) => (scope ? { ...body, internalGroupChat: { recipientScope: scope } } : body);
    return [
        http.get(CONTROLS, () =>
            HttpResponse.json(withScope({ permissionsPageEnabled: true, allowedPermissionToggles: {} })),
        ),
        http.put(CONTROLS, async ({ request }) => HttpResponse.json(await request.json())),
        http.get(TENANT_POLICIES, () => HttpResponse.json(withScope({ tenantId: 7, policies: {} }))),
        http.put(TENANT_POLICIES, async ({ request }) =>
            putFails ? new HttpResponse('{}', { status: 400 }) : HttpResponse.json(await request.json()),
        ),
        http.get(TENANT_BY_ID, () => HttpResponse.json({ id: 7, name: 'Träger Süd', settings: {} })),
        http.get(TENANT_PUBLIC, () => HttpResponse.json({ id: 7, settings: {} })),
        http.get(TENANT_PUBLIC_BY_ID, () => HttpResponse.json({ id: 7, settings: {} })),
        http.get(HANDOVER_REASON_POLICIES, () => HttpResponse.json([])),
    ];
};

const Tile = ({ level }: { level: Level }) =>
    level === 'platform' ? (
        <SuperAdminPermissionsSettings tenantId="7" excludeCardKeys={['liveChat']} />
    ) : (
        // Without the live chat tile, as on the platform: the group-chat tile then starts inside the test frame.
        <TenantPermissionsSettings tenantId="7" excludeCardKeys={['liveChat']} />
    );

const meta = {
    title: 'Settings/Einstellungen/Funktionszugriff/RecipientScopeTile',
    id: 'organisms-permissions-recipientscopetile',
    component: Tile,
    parameters: {
        layout: 'fullscreen',
        // The tile under test; its neighbours (case handover card) have their own stories.
        a11y: { context: '[data-testid="chat-type-card-groupInternal"]' },
    },
    args: { level: 'tenant' },
    decorators: [
        (Story, { args }) => {
            setStoryAuth(args.level === 'platform' ? [UserRole.TenantAdmin] : [UserRole.SingleTenantAdmin], 7);
            return withAdminProviders(Story);
        },
    ],
    beforeEach: async () => {
        const previousLanguage = i18n.language;
        await i18n.changeLanguage('de');
        return () => i18n.changeLanguage(previousLanguage);
    },
} satisfies Meta<typeof Tile>;

export default meta;
type Story = StoryObj<typeof meta>;

const MENU = /^Wer kann ausgewählt werden: Auswahl („Vorgabe oder Empfehlung“ )?öffnen – /;

const control = async (canvasElement: HTMLElement) =>
    within(await within(canvasElement).findByTestId('recipient-scope-control'));

/** Träger admin when the platform made the scope a requirement: visible, locked. */
export const TraegerLockedByPlatform: Story = {
    parameters: { msw: { handlers: handlers({ value: 'TENANT', mode: 'ENFORCED', inherited: true }) } },
    play: async ({ canvasElement }) => {
        const scope = await control(canvasElement);
        await waitFor(() =>
            expect(
                scope.getByRole('button', { name: 'Wer kann ausgewählt werden: Trägerweit · Vorgabe' }),
            ).toBeDisabled(),
        );
        await expect(scope.queryByRole('radio')).toBeNull();
    },
};

/** Träger admin: the server rejects the save; the error shows and the saved value is shown again. */
export const TraegerSaveRejected: Story = {
    parameters: {
        msw: { handlers: handlers({ value: 'AGENCY', mode: 'SUGGESTED', inherited: true }, { putFails: true }) },
    },
    // A frame that scrolls: the shared menu closes when its button is outside the visible area, and
    // the test runner's own frame does not scroll the tall page.
    decorators: [
        (Story) => (
            <div style={{ height: '100vh', overflow: 'auto' }}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvasElement }) => {
        // Query the whole canvas: the tile re-renders its sections once the policies have loaded.
        const canvas = within(canvasElement);
        await waitFor(() => expect(canvas.getByText('Von der Plattform geerbt')).toBeVisible());
        const toggle = canvas.getByRole('button', { name: MENU });
        toggle.scrollIntoView({ block: 'center' });
        // Let the scroll settle first: the menu re-measures its place on scroll and would close again.
        await new Promise((resolve) => {
            setTimeout(resolve, 300);
        });
        await userEvent.click(toggle);
        await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'true'));
        await userEvent.click(await canvas.findByRole('button', { name: 'Plattformweit · Anpassbar' }));
        await expect(
            await findPopup(canvasElement, /Die Einstellung konnte nicht gespeichert werden\./, 'error'),
        ).toHaveTextContent('Berechtigungen');
        await expect(canvas.getByRole('button', { name: MENU })).toHaveAccessibleName(
            /Auf die Beratungsstelle begrenzt · Anpassbar$/,
        );
    },
};

/** Platform admin on a backend that does not send the field yet: default shown read-only, with a note. */
export const PlatformWithoutBackendField: Story = {
    args: { level: 'platform' },
    parameters: { msw: { handlers: handlers() } },
    play: async ({ canvasElement }) => {
        const scope = await control(canvasElement);
        await expect(
            await scope.findByRole('button', {
                name: 'Wer kann ausgewählt werden: Auf die Beratungsstelle begrenzt · Anpassbar',
            }),
        ).toBeDisabled();
        await expect(scope.getByText('Diese Einstellung ist noch nicht verfügbar.')).toBeVisible();
        await expect(scope.queryByRole('button', { name: 'Speichern' })).toBeNull();
    },
};

/**
 * Platform admin, the whole tile: the "Aktiviert · Anpassbar" header and the scope card read as one
 * set — the same lock, the same round button and menu, no separate Speichern or mode tabs.
 */
export const PlatformTile: Story = {
    args: { level: 'platform' },
    parameters: { msw: { handlers: handlers({ value: 'TENANT', mode: 'ENFORCED', inherited: false }) } },
    play: async ({ canvasElement }) => {
        const scope = await control(canvasElement);
        await expect(await scope.findByRole('button', { name: MENU })).toHaveAccessibleName(/Trägerweit · Vorgabe$/);
        await expect(scope.queryByRole('radio')).toBeNull();
        await expect(scope.queryByRole('button', { name: 'Speichern' })).toBeNull();
    },
};

/** The same tile in the personal dark scheme. */
export const PlatformTileDark: Story = {
    ...PlatformTile,
    globals: { scheme: 'dark' },
};

/** Träger admin on a phone, dark scheme, locked by the platform. */
export const TraegerLockedPhoneDark: Story = {
    ...TraegerLockedByPlatform,
    globals: { scheme: 'dark', viewport: { value: 'phone', isRotated: false } },
};
