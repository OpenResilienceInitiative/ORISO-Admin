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
                    'The corner question mark opens a centred tour chooser. Themes show versioned progress for the signed-in audience. Select a theme to start or revisit one of its tours.',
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
        const dialog = await screen.findByRole('dialog', { name: 'Rundgänge' });
        await waitFor(() => expect(dialog).toBeVisible());
        const orientation = await screen.findByRole('button', { name: 'Orientierung' });
        await expect(screen.queryByRole('button', { name: 'Konten' })).not.toBeInTheDocument();
        await waitFor(() => expect(orientation).toBeVisible());
        await userEvent.click(orientation);
        const intro = await screen.findByRole('button', { name: /^Einführung in die Verwaltung/ });
        await waitFor(() => expect(intro).toHaveAccessibleName(/In Bearbeitung Fortsetzen/));
        await expect(screen.getByRole('link', { name: 'Rundgänge verwalten' })).toHaveAttribute(
            'href',
            '/admin/profil/',
        );
        await expect(screen.getByRole('button', { name: 'Rundgänge schließen' })).toBeVisible();
    },
};

export const ThemeOrbit: Story = {
    parameters: fullCatalogue,
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(await canvas.findByRole('button', { name: 'Rundgänge öffnen' }));
        const accounts = await screen.findByRole('button', { name: 'Konten' });
        await waitFor(() => expect(accounts).toHaveAccessibleDescription('1 von 3 abgeschlossen'));
        await expect(screen.getByRole('button', { name: 'Rechtliche Texte' })).toHaveAccessibleDescription(
            '1 von 3 abgeschlossen',
        );
        const themes = screen.getByRole('list', { name: 'Alle Themen' });
        await waitFor(async () => {
            await expect(themes.getAnimations({ subtree: true })).toHaveLength(0);
            await expect(screen.getByRole('button', { name: 'Orientierung' })).toBeVisible();
            await expect(screen.getByRole('button', { name: 'Design und Zugriff' })).toBeVisible();
            await expect(screen.getByRole('button', { name: 'Beratungsstellen' })).toBeVisible();
        });
        await userEvent.hover(accounts);
        // The centre always sums the whole catalogue, never only the theme under the pointer.
        await expect(screen.getByText('2 von 10 Rundgängen abgeschlossen')).toBeVisible();
        await userEvent.unhover(accounts);
    },
};

export const ThemeDetail: Story = {
    ...ThemeOrbit,
    play: async (context) => {
        await ThemeOrbit.play?.(context);
        await context.userEvent.click(screen.getByRole('button', { name: 'Konten' }));
        await expect(screen.getByRole('heading', { name: 'Konten' })).toHaveFocus();
        const invite = await screen.findByRole('button', { name: /^Weitere Träger-Admins hinzufügen/ });
        await expect(invite).toHaveAccessibleName(/Abgeschlossen/);
        await expect(invite.textContent).toContain('Erneut starten');
    },
};

export const Keyboard: Story = {
    parameters: fullCatalogue,
    play: async ({ canvas, userEvent }) => {
        const launcher = await canvas.findByRole('button', { name: 'Rundgänge öffnen' });
        launcher.focus();
        await userEvent.keyboard('{Enter}');
        const dialog = await screen.findByRole('dialog', { name: 'Rundgänge' });
        await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
        await userEvent.tab();
        await expect(screen.getByRole('button', { name: 'Rundgänge schließen' })).toHaveFocus();
        await userEvent.tab();
        const orientation = screen.getByRole('button', { name: 'Orientierung' });
        await expect(orientation).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await expect(screen.getByRole('heading', { name: 'Orientierung' })).toHaveFocus();
        await userEvent.click(screen.getByRole('button', { name: 'Alle Themen' }));
        await expect(screen.getByRole('button', { name: 'Orientierung' })).toHaveFocus();
        // rc-dialog handles Escape using the legacy native keyCode.
        fireEvent.keyDown(screen.getByRole('button', { name: 'Orientierung' }), { key: 'Escape', keyCode: 27 });
        await waitFor(async () => {
            await expect(launcher).toHaveFocus();
            await expect(screen.queryByRole('dialog', { name: 'Rundgänge' })).not.toBeInTheDocument();
        });
    },
};

/** The launcher stays above the phone nav; all topic buttons fit and can open a detail. */
export const Phone390: Story = {
    ...ThemeOrbit,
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
        const { canvas, canvasElement } = context;
        const fab = await canvas.findByRole('button', { name: 'Rundgänge öffnen' });
        const nav = canvasElement.ownerDocument.querySelector('[data-admin-mobile-nav] > div') as HTMLElement;
        await waitFor(() =>
            expect(fab.getBoundingClientRect().bottom).toBeLessThanOrEqual(nav.getBoundingClientRect().top),
        );
        await ThemeOrbit.play?.(context);
        const bounds = screen.getByRole('dialog', { name: 'Rundgänge' }).getBoundingClientRect();
        const topics = ['Orientierung', 'Konten', 'Rechtliche Texte', 'Design und Zugriff', 'Beratungsstellen'];
        await Promise.all(
            topics.map(async (name) => {
                const rect = screen.getByRole('button', { name }).getBoundingClientRect();
                await expect(rect.left).toBeGreaterThanOrEqual(bounds.left);
                await expect(rect.right).toBeLessThanOrEqual(bounds.right);
                await expect(rect.width).toBeGreaterThanOrEqual(44);
            }),
        );
        await context.userEvent.click(screen.getByRole('button', { name: 'Konten' }));
        await waitFor(() => expect(screen.getByRole('heading', { name: 'Konten' })).toBeVisible());
        await context.userEvent.click(screen.getByRole('button', { name: 'Alle Themen' }));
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
        await userEvent.click(await screen.findByRole('button', { name: 'Orientierung' }));
        const dialog = within(screen.getByRole('dialog', { name: 'Rundgänge' }));
        await expect(await dialog.findByRole('status')).toHaveTextContent('Fortschritt wird geladen');
        await expect(screen.queryByRole('button', { name: /^Einführung in die Verwaltung/ })).toBeNull();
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
        await userEvent.click(await screen.findByRole('button', { name: 'Orientierung' }));
        await waitFor(() =>
            expect(screen.getByText('Der gespeicherte Fortschritt konnte nicht geladen werden.')).toBeVisible(),
        );
        await expect(screen.getByRole('button', { name: 'Fortschritt erneut laden' })).toBeVisible();
        await expect(
            screen.getByRole('button', { name: /Einführung in die Verwaltung Vom Anfang starten/ }),
        ).toBeVisible();
        await expect(tourLaunchStore.getSnapshot().request).toBeNull();
    },
};
