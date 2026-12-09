import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { TutorialProgressItem } from '../../api/tutorial/getTutorialProgress';
import routePathNames from '../../appConfig';
import { UserRole } from '../../enums/UserRole';
import { TourLauncher } from './TourLauncher';
import { tourLaunchStore } from './tourLaunchStore';
import { resetTourLauncherPreference, writeTourLauncherVisible } from './tourLauncherPreference';
import { versionedTourProgressRepository } from './versionedTourProgressRepository';
import type { TourDefinition } from './types';

const appSettings = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const roles = vi.hoisted((): { isSuperAdmin: boolean; isStatisticsReader: boolean; role?: UserRole } => ({
    isSuperAdmin: false,
    isStatisticsReader: false,
}));

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, values?: Record<string, unknown>) =>
            values ? `${key} ${Object.values(values).join('/')}` : key,
        i18n: { language: 'de', resolvedLanguage: 'de' },
    }),
}));
vi.mock('../../context/useAppConfig', () => ({
    useAppConfigContext: () => ({ settings: appSettings.current }),
}));
vi.mock('../../hooks/useUserRoles.hook', () => ({
    useUserRoles: () => ({
        hasRole: (required: UserRole | UserRole[]) => [required].flat().some((role) => role === roles.role),
        ...roles,
    }),
}));
vi.mock('./versionedTourProgressRepository', () => ({
    versionedTourProgressRepository: { saveProgress: vi.fn(), getProgress: vi.fn() },
}));

const tour = (id: string, audiences: TourDefinition['audiences']): TourDefinition => ({
    id,
    version: 1,
    surface: 'admin',
    audiences,
    titleKey: `${id}.title`,
    summaryKey: `${id}.summary`,
    steps: [
        { id: 'welcome', target: '', placement: 'center', titleKey: 'Welcome', contentKey: 'Welcome' },
        { id: 'resume-step', target: '', placement: 'center', titleKey: 'Step', contentKey: 'Step' },
    ],
});

const tours = [tour('intro-tour', ['agency_admin', 'platform_admin']), tour('platform-tour', ['platform_admin'])];

const renderLauncher = (catalogue = tours) =>
    render(
        <MemoryRouter initialEntries={['/admin/home']}>
            <TourLauncher tours={catalogue} />
        </MemoryRouter>,
    );

const fab = () => screen.queryByRole('button', { name: 'productTour.launcher.open' });

beforeEach(() => {
    appSettings.current = {};
    roles.isSuperAdmin = false;
    roles.isStatisticsReader = false;
    roles.role = undefined;
    vi.mocked(versionedTourProgressRepository.getProgress).mockClear();
    vi.mocked(versionedTourProgressRepository.getProgress).mockResolvedValue([
        { surface: 'admin', tourId: 'intro-tour', tourVersion: 1, status: 'completed' },
    ]);
});

afterEach(() => {
    cleanup();
    tourLaunchStore.reset();
    window.localStorage.clear();
    resetTourLauncherPreference();
});

describe('TourLauncher', () => {
    const column = (theme: string) => screen.getByRole('region', { name: `productTour.launcher.theme.${theme}` });

    it('lays the tours of the audience out as a board with one column per theme and a manage link', async () => {
        renderLauncher();

        await userEvent.click(fab()!);

        const dialog = screen.getByRole('dialog');
        const orientation = column('orientation');
        expect(within(orientation).getByText('productTour.launcher.completion 1/1')).toBeVisible();
        expect(within(orientation).getByRole('heading', { name: 'intro-tour.title' })).toBeVisible();
        expect(within(orientation).getByText('productTour.overview.status.completed')).toBeVisible();
        expect(within(orientation).getByRole('button', { name: /launcher\.restart/ })).toHaveAccessibleDescription(
            'intro-tour.title',
        );
        expect(within(dialog).queryByText('platform-tour.title')).toBeNull();
        expect(within(dialog).getByRole('link', { name: 'productTour.launcher.manage' })).toHaveAttribute(
            'href',
            routePathNames.userProfile,
        );
    });

    it('closes from the dialog header, the same way in every state', async () => {
        renderLauncher();
        await userEvent.click(fab()!);

        const header = document.querySelector('.ant-modal-header');
        const close = document.querySelector<HTMLButtonElement>('.ant-modal-close');
        expect(header).toHaveTextContent('productTour.launcher.title');
        expect(close).not.toBeNull();
        await userEvent.click(close!);

        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it("shows each tour's purpose, length, step progress and the next step", async () => {
        vi.mocked(versionedTourProgressRepository.getProgress).mockResolvedValue([
            {
                surface: 'admin',
                tourId: 'intro-tour',
                tourVersion: 1,
                status: 'in_progress',
                currentStepId: 'resume-step',
            },
        ]);
        renderLauncher();
        await userEvent.click(fab()!);

        const card = within(column('orientation'));
        expect(await card.findByText('intro-tour.summary')).toBeVisible();
        expect(card.getByText('productTour.launcher.minutes 1')).toBeVisible();
        expect(card.getByText('productTour.launcher.steps 1/2')).toBeVisible();
        expect(card.getByText('productTour.launcher.nextStep Step')).toBeVisible();
        expect(card.getByText('productTour.launcher.recommended.continue')).toBeVisible();
    });

    it('keeps one card open per column and folds the others into short rows', async () => {
        roles.role = UserRole.TenantAdmin;
        vi.mocked(versionedTourProgressRepository.getProgress).mockResolvedValue([]);
        renderLauncher([
            tour('tenant-admins-add', ['tenant_admin']),
            tour('counsellor-accounts', ['tenant_admin']),
            tour('accounts-edit-delete', ['tenant_admin']),
        ]);
        await userEvent.click(fab()!);
        const accounts = within(column('accounts'));

        expect(accounts.getByRole('heading', { name: 'tenant-admins-add.title' })).toBeVisible();
        const row = accounts.getByRole('button', { name: /^accounts-edit-delete\.title/ });
        expect(row).toBeVisible();
        expect(accounts.queryByText('accounts-edit-delete.summary')).toBeNull();

        await userEvent.click(row);

        const opened = accounts.getByRole('heading', { name: 'accounts-edit-delete.title' });
        expect(opened).toHaveFocus();
        expect(accounts.getByText('accounts-edit-delete.summary')).toBeVisible();
        expect(accounts.queryByText('tenant-admins-add.summary')).toBeNull();
        expect(accounts.getByRole('button', { name: /^tenant-admins-add\.title/ })).toBeVisible();
    });

    it.each([
        { role: UserRole.SingleTenantAdmin, expectedInvitations: 0 },
        { role: UserRole.TenantAdmin, expectedInvitations: 1 },
    ])(
        'offers the counsellor invitation tour only when $role can open the links tab',
        async ({ role, expectedInvitations }) => {
            roles.role = role;
            renderLauncher([
                tour('tenant-admins-add', ['tenant_admin']),
                tour('counsellor-accounts', ['tenant_admin']),
            ]);

            await userEvent.click(fab()!);
            const accounts = column('accounts');
            expect(
                await within(accounts).findByText(`productTour.launcher.completion 0/${1 + expectedInvitations}`),
            ).toBeVisible();
            expect(within(accounts).queryAllByText(/^counsellor-accounts\.title/)).toHaveLength(expectedInvitations);
        },
    );

    it('sums every tour, whichever column is focused', async () => {
        roles.role = UserRole.TenantAdmin;
        vi.mocked(versionedTourProgressRepository.getProgress).mockResolvedValue([
            { surface: 'admin', tourId: 'tenant-legal-texts', tourVersion: 1, status: 'completed' },
        ]);
        renderLauncher([
            tour('admin-introduction', ['tenant_admin']),
            tour('tenant-admins-add', ['tenant_admin']),
            tour('tenant-legal-texts', ['tenant_admin']),
        ]);

        await userEvent.click(fab()!);

        const summary = await screen.findByTestId('tour-launcher-summary');
        expect(summary).toHaveTextContent('productTour.launcher.overall 1/3');
        expect(summary).toHaveTextContent('productTour.launcher.steps 2/6');
    });

    it('scrolls a board that is wider than the dialog with previous and next buttons', async () => {
        roles.role = UserRole.TenantAdmin;
        const widths = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(1200);
        const visible = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
        const scrollBy = vi.fn();
        const originalScrollBy = HTMLElement.prototype.scrollBy;
        HTMLElement.prototype.scrollBy = scrollBy;
        try {
            renderLauncher([tour('admin-introduction', ['tenant_admin']), tour('tenant-admins-add', ['tenant_admin'])]);
            await userEvent.click(fab()!);

            const previous = await screen.findByRole('button', { name: 'productTour.launcher.previous' });
            const next = screen.getByRole('button', { name: 'productTour.launcher.next' });
            expect(previous).toBeDisabled();
            await userEvent.click(next);
            expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: expect.any(Number) }));
        } finally {
            widths.mockRestore();
            visible.mockRestore();
            HTMLElement.prototype.scrollBy = originalScrollBy;
        }
    });

    it('loads the progress only when the card opens, not on every page', async () => {
        renderLauncher();
        expect(fab()).not.toBeNull();
        expect(versionedTourProgressRepository.getProgress).not.toHaveBeenCalled();

        await userEvent.click(fab()!);

        expect(versionedTourProgressRepository.getProgress).toHaveBeenCalledTimes(1);
    });

    it('waits for the current checkpoint before letting a returning user launch the tour', async () => {
        let resolveProgress: (items: TutorialProgressItem[]) => void = () => {};
        vi.mocked(versionedTourProgressRepository.getProgress)
            .mockResolvedValueOnce([{ surface: 'admin', tourId: 'intro-tour', tourVersion: 1, status: 'completed' }])
            .mockReturnValueOnce(
                new Promise((resolve) => {
                    resolveProgress = resolve;
                }),
            );
        renderLauncher();
        await userEvent.click(fab()!);
        await screen.findByRole('button', { name: /launcher.restart/ });
        await userEvent.click(document.querySelector<HTMLButtonElement>('.ant-modal-close')!);
        await userEvent.click(fab()!);

        expect(screen.getByRole('status')).toHaveTextContent('productTour.launcher.progress.loading');
        expect(screen.queryByRole('heading', { name: 'intro-tour.title' })).not.toBeInTheDocument();
        expect(tourLaunchStore.getSnapshot().request).toBeNull();
        await act(async () =>
            resolveProgress([
                {
                    surface: 'admin',
                    tourId: 'intro-tour',
                    tourVersion: 1,
                    status: 'in_progress',
                    currentStepId: 'resume-step',
                },
            ]),
        );
        await userEvent.click(await screen.findByRole('button', { name: /overview.action.continue/ }));
        expect(tourLaunchStore.getSnapshot().request?.resumeStepId).toBe('resume-step');
    });

    it('explains a failed progress load and retries without silently starting over', async () => {
        vi.mocked(versionedTourProgressRepository.getProgress)
            .mockRejectedValueOnce(new Error('Progress unavailable'))
            .mockResolvedValueOnce([
                {
                    surface: 'admin',
                    tourId: 'intro-tour',
                    tourVersion: 1,
                    status: 'in_progress',
                    currentStepId: 'resume-step',
                },
            ]);
        renderLauncher();
        await userEvent.click(fab()!);
        expect(await screen.findByRole('status')).toHaveTextContent('productTour.launcher.progress.failed');
        expect(
            screen.getByRole('button', { name: /productTour\.launcher\.progress\.startFromBeginning/ }),
        ).toHaveAccessibleDescription('intro-tour.title');
        expect(tourLaunchStore.getSnapshot().request).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'productTour.launcher.progress.retry' }));
        expect(screen.getByRole('heading', { name: 'productTour.launcher.theme.orientation' })).toHaveFocus();
        await userEvent.click(await screen.findByRole('button', { name: /overview.action.continue/ }));
        expect(tourLaunchStore.getSnapshot().request?.resumeStepId).toBe('resume-step');
    });

    it('only starts from the beginning on a stale-checkpoint failure when the user explicitly chooses it', async () => {
        vi.mocked(versionedTourProgressRepository.getProgress)
            .mockResolvedValueOnce([
                {
                    surface: 'admin',
                    tourId: 'intro-tour',
                    tourVersion: 1,
                    status: 'in_progress',
                    currentStepId: 'resume-step',
                },
            ])
            .mockRejectedValueOnce(new Error('Progress unavailable'));
        renderLauncher();
        await userEvent.click(fab()!);
        await screen.findByRole('button', { name: /overview.action.continue/ });
        await userEvent.click(document.querySelector<HTMLButtonElement>('.ant-modal-close')!);
        await userEvent.click(fab()!);

        expect(screen.queryByRole('button', { name: /overview.action.continue/ })).not.toBeInTheDocument();
        expect(tourLaunchStore.getSnapshot().request).toBeNull();
        await userEvent.click(await screen.findByRole('button', { name: /progress.startFromBeginning/ }));
        expect(tourLaunchStore.getSnapshot().request).toMatchObject({ tourId: 'intro-tour', resumeStepId: undefined });
    });

    it('requests the selected tour from the global host', async () => {
        vi.mocked(versionedTourProgressRepository.getProgress).mockResolvedValue([]);
        renderLauncher();

        await userEvent.click(fab()!);
        await userEvent.click(await screen.findByRole('button', { name: /launcher\.start/ }));

        expect(tourLaunchStore.getSnapshot().request?.tourId).toBe('intro-tour');
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it.each([
        { version: 1, step: 'resume-step', action: 'overview.action.continue', expected: 'resume-step' },
        { version: 1, step: 'removed-step', action: 'launcher.restart', expected: undefined },
        { version: 0, step: 'resume-step', action: 'launcher.start', expected: undefined },
    ])(
        'resumes only a known step of the current tour version ($version / $step)',
        async ({ version, step, action, expected }) => {
            vi.mocked(versionedTourProgressRepository.getProgress).mockResolvedValue([
                {
                    surface: 'admin',
                    tourId: 'intro-tour',
                    tourVersion: version,
                    status: 'in_progress',
                    currentStepId: step,
                },
            ]);
            renderLauncher();

            await userEvent.click(fab()!);
            await userEvent.click(await screen.findByRole('button', { name: new RegExp(action) }));

            expect(tourLaunchStore.getSnapshot().request).toMatchObject({
                tourId: 'intro-tour',
                resumeStepId: expected,
            });
        },
    );

    it('hides itself while a tour runs and comes back afterwards', () => {
        renderLauncher();
        expect(fab()).not.toBeNull();

        act(() => tourLaunchStore.requestLaunch('intro-tour'));
        expect(fab()).toBeNull();

        act(() => tourLaunchStore.finish());
        expect(fab()).not.toBeNull();
    });

    it('disappears completely when the per-user switch is off', () => {
        renderLauncher();

        act(() => writeTourLauncherVisible(undefined, false));

        expect(fab()).toBeNull();
        expect(document.querySelector('[data-admin-tour-launcher]')).toBeNull();
    });

    it('respects the central tours setting', () => {
        appSettings.current = { enableWalkthrough: false };
        renderLauncher();
        expect(fab()).toBeNull();
    });

    it('offers nothing to a statistics reader', () => {
        roles.isStatisticsReader = true;
        renderLauncher();
        expect(fab()).toBeNull();
    });

    it('sits in a fixed corner wrapper, outside the page flow', () => {
        renderLauncher();
        expect(fab()!.closest('[data-admin-tour-launcher]')).not.toBeNull();
    });
});
