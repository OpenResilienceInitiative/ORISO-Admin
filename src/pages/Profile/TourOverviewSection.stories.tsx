import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, fireEvent, screen, waitFor, within } from 'storybook/test';
import { TourOverviewSection } from '../../components/productTour/TourOverviewSection';
import { profileUserDataHandlers, tutorialProgressHandler } from '../../test/profileUserData';
import { inTheRaster, withRoles } from './profileStory.matrix';
import { UserProfile } from './UserProfile';

const meta = {
    title: 'Settings/Mein Account/TourOverviewSection',
    id: 'pages-profile-touroverviewsection',
    component: TourOverviewSection,
    parameters: { layout: 'padded', msw: { handlers: [tutorialProgressHandler] } },
    decorators: [withRoles(['agency-admin'])],
} satisfies Meta<typeof TourOverviewSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** As it sits on the page; narrow the viewport to 390 px to see it stack. */
export const InTheRaster: Story = {
    parameters: { tileWidth: 'none' },
    render: () => inTheRaster(() => <TourOverviewSection />),
};

const profileHandlers = [
    http.get('*/service/agencyadmin/agencies', () => HttpResponse.json({ total: 0, _embedded: [] })),
    http.get('*/service/users/tutorials/progress', () =>
        HttpResponse.json([
            { tourId: 'admin-introduction', tourVersion: 1, surface: 'admin', status: 'completed' },
            {
                tourId: 'counsellor-accounts',
                tourVersion: 1,
                surface: 'admin',
                status: 'in_progress',
                currentStepId: 'who',
            },
        ]),
    ),
    ...profileUserDataHandlers,
];

export const ProfileDesktop: Story = {
    name: 'Meine Rundgänge im Profil · Desktop',
    parameters: { layout: 'fullscreen', msw: { handlers: profileHandlers } },
    decorators: [withRoles(['tenant-admin'])],
    render: () => <UserProfile />,
    play: async ({ canvas }) => {
        const card = canvas.getByTestId('profile-tours-card');
        const list = await within(card).findByRole('list', { name: 'Meine Rundgänge' });
        await expect(within(list).getByRole('button', { name: 'Neu starten' })).toBeVisible();
        await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    },
};

export const ProfileTablet: Story = {
    ...ProfileDesktop,
    name: 'Meine Rundgänge im Profil · Tablet',
    globals: { viewport: { value: 'tablet', isRotated: false } },
};

export const ProfilePhone: Story = {
    ...ProfileDesktop,
    name: 'Meine Rundgänge im Profil · Handy',
    globals: { viewport: { value: 'mobile2', isRotated: false } },
    play: async ({ canvas, userEvent }) => {
        const card = canvas.getByTestId('profile-tours-card');
        const list = await within(card).findByRole('list', { name: 'Meine Rundgänge' });
        const [first, second] = within(list).getAllByRole('listitem');
        await waitFor(() => {
            const viewport = list.getBoundingClientRect();
            const bounds = first.getBoundingClientRect();
            expect(bounds.width).toBeLessThanOrEqual(viewport.width);
            expect(bounds.right).toBeLessThanOrEqual(viewport.right);
        });
        const stride = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
        await userEvent.click(await within(card).findByRole('button', { name: 'Weiter' }));
        const previous = within(card).getByRole('button', { name: 'Zurück' });
        await waitFor(() => {
            expect(Math.abs(list.scrollLeft - stride)).toBeLessThan(2);
            expect(previous).toBeEnabled();
        });
        await userEvent.click(previous);
        await waitFor(() => expect(list.scrollLeft).toBeLessThan(2));
        await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    },
};

export const ProfileLearningOverview: Story = {
    ...ProfileDesktop,
    name: 'Optionale Gesamtübersicht öffnen und schließen',
    play: async ({ canvas, userEvent }) => {
        const opener = await canvas.findByRole('button', { name: 'Gesamtübersicht öffnen' });
        await userEvent.click(opener);
        const dialog = await screen.findByRole('dialog', { name: /^Rundgänge im Überblick/ });
        const introduction = await within(dialog).findByRole('region', { name: 'Einführung in die Verwaltung' });
        const nextTour = within(introduction).getByRole('button', { name: 'Weitere Träger-Admins hinzufügen' });
        await userEvent.click(nextTour);
        await waitFor(() =>
            expect(within(dialog).getByRole('region', { name: 'Weitere Träger-Admins hinzufügen' })).toBeVisible(),
        );
        // The modal adapter still reads Escape's legacy key code.
        fireEvent.keyDown(dialog, { key: 'Escape', code: 'Escape', keyCode: 27 });
        await waitFor(() => expect(dialog).not.toBeVisible());
        await waitFor(() => expect(opener).toHaveFocus());
    },
};
