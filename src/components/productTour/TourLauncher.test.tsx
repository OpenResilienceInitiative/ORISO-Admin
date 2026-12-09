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
        t: (key: string, values?: { completed?: number; total?: number }) =>
            values ? `${key} ${values.completed}/${values.total}` : key,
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
    it('lists the tours of the audience with their status and a manage link', async () => {
        renderLauncher();

        await userEvent.click(fab()!);

        const menu = screen.getByRole('dialog');
        const theme = within(menu).getByRole('button', { name: 'productTour.launcher.theme.orientation' });
        expect(theme).toHaveAccessibleDescription('productTour.launcher.completion 1/1');
        await userEvent.click(theme);
        const intro = await within(menu).findByRole('button', { name: /^intro-tour\.title/ });
        expect(intro).toHaveAccessibleName(/productTour\.overview\.status\.completed/);
        expect(within(menu).queryByRole('button', { name: /^platform-tour\.title/ })).toBeNull();
        expect(within(menu).getByRole('link', { name: 'productTour.launcher.manage' })).toHaveAttribute(
            'href',
            routePathNames.userProfile,
        );
    });

    it('sums every tour in the centre, whichever theme has the pointer or focus', async () => {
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
        const orientation = await screen.findByRole('button', { name: 'productTour.launcher.theme.orientation' });
        await userEvent.hover(orientation);
        orientation.focus();

        const summary = await screen.findByTestId('tour-launcher-summary');
        expect(summary).toHaveTextContent('productTour.launcher.overall 1/3');
        expect(summary).toHaveTextContent('productTour.launcher.steps 2/6');
        expect(summary).not.toHaveTextContent('productTour.launcher.completion');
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
            const accounts = screen.getByRole('button', { name: 'productTour.launcher.theme.accounts' });
            expect(accounts).toHaveAccessibleDescription(
                `productTour.launcher.completion 0/${1 + expectedInvitations}`,
            );
            await userEvent.click(accounts);
            expect(screen.getByRole('button', { name: /^tenant-admins-add\.title/ })).toBeVisible();
            expect(screen.queryAllByRole('button', { name: /^counsellor-accounts\.title/ })).toHaveLength(
                expectedInvitations,
            );
        },
    );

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
        await userEvent.click(screen.getByRole('button', { name: 'productTour.launcher.theme.orientation' }));
        await screen.findByRole('button', { name: /launcher.restart/ });
        await userEvent.click(screen.getByRole('button', { name: 'productTour.launcher.close' }));
        await userEvent.click(fab()!);
        await userEvent.click(screen.getByRole('button', { name: 'productTour.launcher.theme.orientation' }));

        expect(screen.getByRole('status')).toHaveTextContent('productTour.launcher.progress.loading');
        expect(screen.queryByRole('button', { name: /^intro-tour\.title/ })).not.toBeInTheDocument();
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
        await userEvent.click(screen.getByRole('button', { name: 'productTour.launcher.theme.orientation' }));
        expect(screen.getByRole('status')).toHaveTextContent('productTour.launcher.progress.failed');
        expect(screen.getByRole('button', { name: /^intro-tour\.title/ })).toHaveAccessibleName(
            /productTour\.launcher\.progress\.startFromBeginning/,
        );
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
        await userEvent.click(screen.getByRole('button', { name: 'productTour.launcher.theme.orientation' }));
        await screen.findByRole('button', { name: /overview.action.continue/ });
        await userEvent.click(screen.getByRole('button', { name: 'productTour.launcher.close' }));
        await userEvent.click(fab()!);
        await userEvent.click(screen.getByRole('button', { name: 'productTour.launcher.theme.orientation' }));

        expect(screen.queryByRole('button', { name: /overview.action.continue/ })).not.toBeInTheDocument();
        expect(tourLaunchStore.getSnapshot().request).toBeNull();
        await userEvent.click(await screen.findByRole('button', { name: /progress.startFromBeginning/ }));
        expect(tourLaunchStore.getSnapshot().request).toMatchObject({ tourId: 'intro-tour', resumeStepId: undefined });
    });

    it('requests the selected tour from the global host', async () => {
        renderLauncher();

        await userEvent.click(fab()!);
        await userEvent.click(await screen.findByRole('button', { name: 'productTour.launcher.theme.orientation' }));
        await userEvent.click(await screen.findByRole('button', { name: /^intro-tour\.title/ }));

        expect(tourLaunchStore.getSnapshot().request?.tourId).toBe('intro-tour');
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
            await userEvent.click(
                await screen.findByRole('button', { name: 'productTour.launcher.theme.orientation' }),
            );
            const intro = await screen.findByRole('button', { name: new RegExp(action) });
            await userEvent.click(intro);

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
