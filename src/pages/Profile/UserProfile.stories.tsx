import { http, HttpResponse } from 'msw';
import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, screen, waitFor, within } from 'storybook/test';
import { AdminDisplayBoundary, LanguageAwareConfigProvider } from '../../AdminApp';
import { profileUserDataHandlers } from '../../test/profileUserData';
import { withRoles } from './profileStory.matrix';
import { UserProfile } from './UserProfile';

/**
 * "Mein Account" as the Beratungsstellen-Admin sees it: all tiles in the settings raster.
 * Check it at Laptop 1280 and Phone 390: tiles share the rows, nothing scrolls sideways.
 */
const meta = {
    title: 'Settings/Mein Account/UserProfile',
    id: 'pages-profile-userprofile',
    component: UserProfile,
    parameters: { layout: 'fullscreen', msw: { handlers: profileUserDataHandlers } },
    decorators: [withRoles(['agency-admin', 'user-admin'])],
} satisfies Meta<typeof UserProfile>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A Beratungsstellen-Admin's tiles also list the centres it looks after. */
const displayHandlers = [
    ...profileUserDataHandlers,
    http.get('*/service/agencyadmin/agencies', () =>
        HttpResponse.json({
            total: 1,
            _embedded: [
                {
                    id: 1,
                    name: 'Beratungsstelle Beispiel',
                    postcode: '10115',
                    city: 'Berlin',
                    tenantId: 1,
                    deleteDate: null,
                    topics: [{ id: 1, name: 'Familienberatung', status: 'ACTIVE' }],
                },
            ],
        }),
    ),
];

export const BeratungsstellenAdmin: Story = {
    parameters: { msw: { handlers: displayHandlers } },
    play: async ({ canvas }) => {
        await waitFor(() => expect(canvas.getByTestId('profile-roles-card')).toBeInTheDocument());
        await expect(canvas.getByTestId('profile-absence-card')).toBeInTheDocument();
        await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    },
};

/** A Träger-Admin has no personal data tile on this page. */
export const TraegerAdmin: Story = {
    parameters: { msw: { handlers: displayHandlers } },
    decorators: [withRoles(['tenant-admin'])],
    play: async ({ canvas }) => {
        await waitFor(() => expect(canvas.getByTestId('profile-roles-card')).toBeInTheDocument());
    },
};

export const StatisticsReader: Story = {
    decorators: [withRoles(['statistics-reader'])],
    play: async ({ canvas }) => {
        await expect(await canvas.findByTestId('profile-roles-card')).toBeInTheDocument();
        await expect(canvas.getByText(/^(Statistik-Leser·in|Statistics reader)$/)).toBeVisible();
        await expect(
            canvas.getByText(
                /Diese Rolle vergibt die Plattform-Administration|Platform administrators assign this role/,
            ),
        ).toBeVisible();
        await expect(canvas.queryByTestId('profile-absence-card')).toBeNull();
        await expect(canvas.queryByText(/^(Private Daten|Personal data)$/)).toBeNull();
        await expect(canvas.getByText(/^(Passwort|Password)$/)).toBeInTheDocument();
    },
};

const ProfileDisplayExperiment = () => (
    <LanguageAwareConfigProvider>
        <AdminDisplayBoundary theming={{ primaryColor: '#b4ddee', accent: '#f2d16b' }}>
            <UserProfile />
        </AdminDisplayBoundary>
    </LanguageAwareConfigProvider>
);

export const PersonalDisplayAgency: Story = {
    parameters: { msw: { handlers: displayHandlers } },
    render: () => <ProfileDisplayExperiment />,
};

export const PersonalDisplayTenant: Story = {
    parameters: { msw: { handlers: displayHandlers } },
    decorators: [withRoles(['tenant-admin'])],
    render: () => <ProfileDisplayExperiment />,
};

/**
 * ORISO-Admin#1742: the "Zugänglichkeit" card drives the whole Admin. Pick a choice in the card and the
 * workspace follows: the calm grey dark by default, the deep dark only with high contrast, and the root font
 * size (so every text in rem) with the text size.
 */
const ProfileDisplayOriso = () => (
    <LanguageAwareConfigProvider>
        <AdminDisplayBoundary theming={null}>
            <UserProfile />
        </AdminDisplayBoundary>
    </LanguageAwareConfigProvider>
);

const rootToken = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const choose = async (
    canvas: Parameters<NonNullable<Story['play']>>[0]['canvas'],
    userEvent: Parameters<NonNullable<Story['play']>>[0]['userEvent'],
    field: RegExp,
    option: RegExp,
) => {
    await userEvent.click(await canvas.findByRole('combobox', { name: field }));
    await userEvent.click(await screen.findByRole('option', { name: option }));
    // The popup closes with an animation; the checks run on the settled page.
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
};

export const DisplayCalmDark: Story = {
    name: 'Display: calm dark (standard contrast)',
    parameters: { msw: { handlers: displayHandlers } },
    render: () => <ProfileDisplayOriso />,
    play: async ({ canvas, userEvent }) => {
        await choose(canvas, userEvent, /Farbschema|Colour scheme/, /^(Dunkel|Dark)$/);
        await waitFor(() => expect(rootToken('--admin-workspace-background')).toBe('#1f1f20'));
        await expect(rootToken('--admin-form-card-surface')).toBe('#2e2e2f');
    },
};

export const DisplayDarkHighContrast: Story = {
    name: 'Display: dark + high contrast (deep)',
    parameters: { msw: { handlers: displayHandlers } },
    render: () => <ProfileDisplayOriso />,
    play: async ({ canvas, userEvent }) => {
        await choose(canvas, userEvent, /Farbschema|Colour scheme/, /^(Dunkel|Dark)$/);
        await choose(canvas, userEvent, /Kontrast|Contrast/, /^(Hoch|High)$/);
        await waitFor(() => expect(rootToken('--admin-workspace-background')).toBe('#131314'));
        await expect(rootToken('--m3-on-surface')).toBe('#ffffff');
    },
};

/** Contrast layer (ORISO-Admin#1742): High is one flat white surface with strong card edges and no elevation. */
export const DisplayLightHighContrast: Story = {
    name: 'Display: light + high contrast (layer)',
    parameters: { msw: { handlers: displayHandlers } },
    render: () => <ProfileDisplayOriso />,
    play: async ({ canvas, userEvent }) => {
        await choose(canvas, userEvent, /Farbschema|Colour scheme/, /^(Hell|Light)$/);
        await choose(canvas, userEvent, /Kontrast|Contrast/, /^(Hoch|High)$/);
        await waitFor(() => expect(rootToken('--admin-workspace-background')).toBe('#ffffff'));
        await expect(rootToken('--admin-form-card-surface')).toBe('#ffffff');
        await expect(rootToken('--admin-card-outline')).toBe(rootToken('--admin-layer-edge'));
        await expect(getComputedStyle(document.documentElement).getPropertyValue('--admin-card-elevation').trim()).toBe(
            '0 0 0 transparent',
        );
    },
};

/** Contrast layer, Medium: the calm surfaces stay, every card gets a visible edge. */
export const DisplayLightMediumContrast: Story = {
    name: 'Display: light + medium contrast (edges)',
    parameters: { msw: { handlers: displayHandlers } },
    render: () => <ProfileDisplayOriso />,
    play: async ({ canvas, userEvent }) => {
        await choose(canvas, userEvent, /Farbschema|Colour scheme/, /^(Hell|Light)$/);
        await choose(canvas, userEvent, /Kontrast|Contrast/, /^(Mittel|Medium)$/);
        await waitFor(() => expect(rootToken('--admin-card-outline')).not.toBe(''));
        await expect(rootToken('--admin-card-outline')).toBe(rootToken('--admin-layer-edge'));
        await expect(rootToken('--admin-workspace-background')).toBe('#fcf9f9');
    },
};

/** Dark + Medium keeps the calm grey but adds the layer edge, so it differs from dark Standard (#1742). */
export const DisplayDarkMediumContrast: Story = {
    name: 'Display: dark + medium contrast (calm grey with edges)',
    parameters: { msw: { handlers: displayHandlers } },
    render: () => <ProfileDisplayOriso />,
    play: async ({ canvas, userEvent }) => {
        await choose(canvas, userEvent, /Farbschema|Colour scheme/, /^(Dunkel|Dark)$/);
        await choose(canvas, userEvent, /Kontrast|Contrast/, /^(Mittel|Medium)$/);
        await waitFor(() => expect(rootToken('--admin-card-outline')).not.toBe(''));
        await expect(rootToken('--admin-card-outline')).toBe(rootToken('--admin-layer-edge'));
        await expect(rootToken('--admin-workspace-background')).toBe('#1f1f20');
    },
};

export const DisplayTextSize150: Story = {
    name: 'Display: text size 150 %',
    parameters: { msw: { handlers: displayHandlers } },
    render: () => <ProfileDisplayOriso />,
    play: async ({ canvas, userEvent }) => {
        await choose(canvas, userEvent, /Textgröße|Text size/, /^150\s?%$/);
        await waitFor(() => expect(getComputedStyle(document.documentElement).fontSize).toBe('24px'));
    },
};

export const DisplayTextSize200: Story = {
    name: 'Display: text size 200 %',
    parameters: { msw: { handlers: displayHandlers } },
    render: () => <ProfileDisplayOriso />,
    play: async ({ canvas, userEvent }) => {
        await choose(canvas, userEvent, /Textgröße|Text size/, /^200\s?%$/);
        await waitFor(() => expect(getComputedStyle(document.documentElement).fontSize).toBe('32px'));
        // The card title is in rem, so it doubles with the root.
        const title = within(canvas.getByTestId('profile-display')).getByRole('heading');
        await expect(parseFloat(getComputedStyle(title).fontSize)).toBeGreaterThanOrEqual(40);
    },
};
