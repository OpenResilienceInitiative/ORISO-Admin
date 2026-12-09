import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves for TypeScript and Vite
import { expect, fireEvent, screen, waitFor, within } from 'storybook/test';
import { delay, http, HttpResponse } from 'msw';
import { setSessionTokens } from '../../api/auth/tokenSessionStore';
import i18n from '../../i18n';
import { TourLauncher } from './TourLauncher';
import { tourLaunchStore } from './tourLaunchStore';
import { resetTourLauncherPreference } from './tourLauncherPreference';

const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');

const progressHandler = http.get('*/service/users/tutorials/progress', () =>
    HttpResponse.json([
        {
            surface: 'admin',
            tourId: 'admin-introduction',
            tourVersion: 1,
            status: 'in_progress',
            currentStepId: 'navigation',
        },
        { surface: 'admin', tourId: 'tenant-admins-add', tourVersion: 1, status: 'completed' },
        { surface: 'admin', tourId: 'accounts-edit-delete', tourVersion: 1, status: 'skipped' },
        { surface: 'admin', tourId: 'tenant-legal-texts', tourVersion: 1, status: 'completed' },
    ]),
);
const fullCatalogue = { tourRole: 'tenant-admin' };

const meta = {
    title: 'Molecules/ProductTour/TourLauncher',
    component: TourLauncher,
    parameters: {
        layout: 'fullscreen',
        msw: { handlers: [progressHandler] },
        docs: {
            description: {
                component:
                    'The corner question mark opens the tour board: one column per theme, one open card per column with purpose, length, step progress and the next step, the other tours as short rows. A wide board scrolls sideways with previous and next buttons. Close sits in the dialog header.',
            },
        },
    },
    async beforeEach() {
        const previous = i18n.language;
        await i18n.changeLanguage('de');
        return async () => {
            await i18n.changeLanguage(previous);
        };
    },
    decorators: [
        (Story, { parameters }) => {
            setSessionTokens(
                `${encode({ alg: 'none' })}.${encode({
                    sub: 'story-admin',
                    realm_access: { roles: [parameters.tourRole ?? 'agency-admin'] },
                })}.x`,
                'refresh',
            );
            tourLaunchStore.reset();
            try {
                window.localStorage.removeItem('oriso.admin.tourLauncher.visible.story-admin');
            } catch {
                // Storage may be blocked; the launcher defaults to visible.
            }
            resetTourLauncherPreference();
            return (
                <main style={{ minHeight: 560, padding: '56px clamp(20px, 8vw, 112px)' }}>
                    <div aria-hidden="true" style={{ maxWidth: 850, display: 'grid', gap: 18 }}>
                        <div style={{ color: 'var(--m3-on-surface)', fontSize: '1.8rem' }}>Verwaltung</div>
                        {['Konten', 'Beratungsstellen', 'Rechtliche Texte'].map((section) => (
                            <div
                                key={section}
                                style={{
                                    padding: 22,
                                    borderRadius: 16,
                                    background: 'var(--m3-surface-container-high)',
                                    color: 'var(--m3-on-surface)',
                                }}
                            >
                                {section}
                            </div>
                        ))}
                    </div>
                    <Story />
                </main>
            );
        },
    ],
} satisfies Meta<typeof TourLauncher>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {
    play: async ({ canvas }) => {
        const fab = await canvas.findByRole('button', { name: 'Rundgänge öffnen' });
        await expect(fab).toHaveAttribute('aria-expanded', 'false');
        await expect(fab.closest('[data-admin-tour-launcher]')).toHaveStyle({ position: 'fixed' });
    },
};

export const Open: Story = {
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(await canvas.findByRole('button', { name: 'Rundgänge öffnen' }));
        const dialog = await screen.findByRole('dialog', { name: /^Rundgänge/ });
        await waitFor(() => expect(dialog).toBeVisible());
        const orientation = await screen.findByRole('region', { name: 'Orientierung' });
        await expect(screen.queryByRole('region', { name: 'Konten' })).not.toBeInTheDocument();
        // A Stellen-Admin gets the introduction and the cascade, the interrupted one open.
        await expect(
            await within(orientation).findByRole('heading', { name: 'Einführung in die Verwaltung' }),
        ).toBeVisible();
        await expect(within(orientation).getByText('Hier weitermachen')).toBeVisible();
        await expect(within(orientation).getByRole('button', { name: /^Wer legt was fest\?/ })).toHaveAttribute(
            'aria-expanded',
            'false',
        );
        await expect(screen.getByRole('link', { name: 'Rundgänge verwalten' })).toHaveAttribute(
            'href',
            '/admin/profil/',
        );
    },
};

export const Board: Story = {
    parameters: fullCatalogue,
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(await canvas.findByRole('button', { name: 'Rundgänge öffnen' }));
        const total = await screen.findByText('2 von 11 Rundgängen abgeschlossen');
        await waitFor(() => expect(total).toBeVisible());
        const columns = ['Orientierung', 'Konten', 'Rechtliche Texte', 'Design und Zugriff', 'Beratungsstellen'];
        for (const name of columns) {
            await expect(screen.getByRole('region', { name })).toBeInTheDocument();
        }
        const accounts = within(screen.getByRole('region', { name: 'Konten' }));
        await expect(accounts.getByText('1 von 3 abgeschlossen')).toBeVisible();
        const intro = within(screen.getByRole('region', { name: 'Orientierung' }));
        await expect(intro.getByText(/^Weiter mit:/)).toBeVisible();
        await expect(intro.getByRole('button', { name: 'Fortsetzen' })).toHaveAccessibleDescription(
            'Einführung in die Verwaltung',
        );
    },
};

export const SwitchCard: Story = {
    parameters: fullCatalogue,
    play: async (context) => {
        await Board.play?.(context);
        const accounts = within(screen.getByRole('region', { name: 'Konten' }));
        await context.userEvent.click(accounts.getByRole('button', { name: /^Konten bearbeiten und löschen/ }));
        await expect(accounts.getByRole('heading', { name: 'Konten bearbeiten und löschen' })).toHaveFocus();
        await expect(accounts.getByRole('button', { name: /^Weitere Träger-Admins hinzufügen/ })).toHaveAttribute(
            'aria-expanded',
            'false',
        );
    },
};

export const Keyboard: Story = {
    parameters: fullCatalogue,
    play: async ({ canvas, userEvent }) => {
        const launcher = await canvas.findByRole('button', { name: 'Rundgänge öffnen' });
        launcher.focus();
        await userEvent.keyboard('{Enter}');
        const dialog = await screen.findByRole('dialog', { name: /^Rundgänge/ });
        await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
        await screen.findByText(/Rundgängen abgeschlossen/);
        const row = screen.getByRole('button', { name: /^Wer legt was fest\?/ });
        row.focus();
        await userEvent.keyboard('{Enter}');
        await expect(screen.getByRole('heading', { name: 'Wer legt was fest?' })).toHaveFocus();
        // rc-dialog handles Escape using the legacy native keyCode.
        fireEvent.keyDown(screen.getByRole('heading', { name: 'Wer legt was fest?' }), { key: 'Escape', keyCode: 27 });
        await waitFor(async () => {
            await expect(launcher).toHaveFocus();
            await expect(screen.queryByRole('dialog', { name: /^Rundgänge/ })).not.toBeInTheDocument();
        });
    },
};

/** The launcher stays above the phone nav; the board scrolls sideways with the arrow buttons. */
export const Phone390: Story = {
    parameters: fullCatalogue,
    globals: { viewport: { value: 'phone', isRotated: false } },
    decorators: [
        (Story) => (
            <>
                <Story />
                <div
                    data-admin-mobile-nav
                    style={{ position: 'fixed', zIndex: 950, right: 6, bottom: 6, left: 6, pointerEvents: 'none' }}
                >
                    <div
                        style={{
                            height: 72,
                            borderRadius: 36,
                            background: 'var(--m3-surface-container-lowest, #ffffff)',
                            boxShadow: '0 2px 6px rgb(0 0 0 / 15%)',
                        }}
                    />
                </div>
            </>
        ),
    ],
    play: async (context) => {
        const { canvas, canvasElement, userEvent } = context;
        const fab = await canvas.findByRole('button', { name: 'Rundgänge öffnen' });
        const nav = canvasElement.ownerDocument.querySelector('[data-admin-mobile-nav] > div') as HTMLElement;
        await waitFor(() =>
            expect(fab.getBoundingClientRect().bottom).toBeLessThanOrEqual(nav.getBoundingClientRect().top),
        );
        await userEvent.click(fab);
        await screen.findByText(/Rundgängen abgeschlossen/);
        const next = await screen.findByRole('button', { name: 'Weitere Themen' });
        await expect(screen.getByRole('button', { name: 'Vorherige Themen' })).toBeDisabled();
        await userEvent.click(next);
        await waitFor(() => expect(screen.getByRole('button', { name: 'Vorherige Themen' })).toBeEnabled());
        const bounds = screen.getByRole('dialog', { name: /^Rundgänge/ }).getBoundingClientRect();
        await expect(bounds.right).toBeLessThanOrEqual(window.innerWidth);
    },
};

export const ProgressLoading: Story = {
    parameters: {
        msw: {
            handlers: [
                http.get('*/service/users/tutorials/progress', async () => {
                    await delay('infinite');
                    return HttpResponse.json([]);
                }),
            ],
        },
    },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(await canvas.findByRole('button', { name: 'Rundgänge öffnen' }));
        const dialog = within(await screen.findByRole('dialog', { name: /^Rundgänge/ }));
        await expect(await dialog.findByRole('status')).toHaveTextContent('Fortschritt wird geladen');
        await expect(screen.queryByRole('heading', { name: 'Einführung in die Verwaltung' })).toBeNull();
    },
};

export const ProgressUnavailable: Story = {
    parameters: {
        msw: {
            handlers: [http.get('*/service/users/tutorials/progress', () => new HttpResponse(null, { status: 503 }))],
        },
    },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(await canvas.findByRole('button', { name: 'Rundgänge öffnen' }));
        await waitFor(() =>
            expect(screen.getByText('Der gespeicherte Fortschritt konnte nicht geladen werden.')).toBeVisible(),
        );
        await expect(screen.getByRole('button', { name: 'Fortschritt erneut laden' })).toBeVisible();
        await expect(screen.getByRole('button', { name: 'Vom Anfang starten' })).toHaveAccessibleDescription(
            'Einführung in die Verwaltung',
        );
        await expect(tourLaunchStore.getSnapshot().request).toBeNull();
    },
};
