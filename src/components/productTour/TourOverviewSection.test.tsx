import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { MemoryRouter } from 'react-router-dom';
import { runtimeConfig } from '../../config/runtimeConfig';
import { UserRole } from '../../enums/UserRole';
import { TourOverviewSection } from './TourOverviewSection';
import { tourLaunchStore } from './tourLaunchStore';
import { readTourLauncherVisible, resetTourLauncherPreference } from './tourLauncherPreference';
import { versionedTourProgressRepository } from './versionedTourProgressRepository';

const scope = vi.hoisted((): { role?: UserRole; isTenantScopedAdmin: boolean } => ({ isTenantScopedAdmin: false }));
const initialJourneysConfig = runtimeConfig.journeysEnabled;

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'de', resolvedLanguage: 'de' } }),
}));
vi.mock('../Card', () => ({ Card: ({ children }: any) => <section>{children}</section> }));
vi.mock('../../hooks/useUserRoles.hook', () => ({
    useUserRoles: () => ({
        hasRole: (required: UserRole | UserRole[]) => [required].flat().some((role) => role === scope.role),
        isSuperAdmin: false,
        isTenantScopedAdmin: scope.isTenantScopedAdmin,
    }),
}));
vi.mock('./tourDefinitions', async (importOriginal) => {
    const definitions = await importOriginal<typeof import('./tourDefinitions')>();
    const relevantTours = new Set(['counsellor-accounts', 'registration-journeys']);
    return {
        ...definitions,
        adminTours: [
            {
                id: 'section-tour',
                version: 1,
                surface: 'admin',
                audiences: ['agency_admin', 'tenant_admin'],
                titleKey: 'section.title',
                summaryKey: 'section.summary',
                steps: [],
            },
            ...definitions.adminTours.filter(({ id }) => relevantTours.has(id)),
        ],
    };
});
vi.mock('./versionedTourProgressRepository', () => ({
    versionedTourProgressRepository: { saveProgress: vi.fn(), getProgress: vi.fn(() => Promise.resolve([])) },
}));

beforeEach(() => {
    vi.mocked(versionedTourProgressRepository.getProgress).mockClear();
});

const renderSection = () => render(<TourOverviewSection />, { wrapper: MemoryRouter });

afterEach(() => {
    cleanup();
    scope.role = undefined;
    scope.isTenantScopedAdmin = false;
    runtimeConfig.journeysEnabled = initialJourneysConfig;
    tourLaunchStore.reset();
    window.localStorage.clear();
    resetTourLauncherPreference();
});

describe('TourOverviewSection', () => {
    it('only requests the launch; the global host runs the tour', async () => {
        renderSection();

        fireEvent.click(await screen.findByRole('button', { name: 'productTour.overview.action.start' }));

        expect(tourLaunchStore.getSnapshot().request?.tourId).toBe('section-tour');
        expect(document.querySelector('.react-joyride__overlay')).toBeNull();
    });

    it('reloads the progress after a tour finished', async () => {
        renderSection();
        await screen.findByRole('button', { name: 'productTour.overview.action.start' });
        expect(versionedTourProgressRepository.getProgress).toHaveBeenCalledTimes(1);

        act(() => tourLaunchStore.finish());

        await waitFor(() => expect(versionedTourProgressRepository.getProgress).toHaveBeenCalledTimes(2));
    });

    it('switches the "?" tour launcher off and on for this user', async () => {
        renderSection();
        await screen.findByRole('button', { name: 'productTour.overview.action.start' });
        const toggle = screen.getByRole('switch', { name: 'productTour.launcher.switch' });
        expect(toggle).toHaveAttribute('aria-checked', 'true');

        fireEvent.click(toggle);

        expect(toggle).toHaveAttribute('aria-checked', 'false');
        expect(readTourLauncherVisible(undefined)).toBe(false);
    });

    it.each([
        { role: UserRole.TenantAdmin, isTenantScopedAdmin: true, journeysEnabled: true, journeys: true, invites: true },
        {
            role: UserRole.TenantAdmin,
            isTenantScopedAdmin: true,
            journeysEnabled: false,
            journeys: false,
            invites: true,
        },
        {
            role: UserRole.SingleTenantAdmin,
            isTenantScopedAdmin: false,
            journeysEnabled: true,
            journeys: false,
            invites: false,
        },
    ])('lists only tours available to $role with journeysEnabled=$journeysEnabled', async (scenario) => {
        scope.role = scenario.role;
        scope.isTenantScopedAdmin = scenario.isTenantScopedAdmin;
        runtimeConfig.journeysEnabled = scenario.journeysEnabled;
        renderSection();
        await screen.findByRole('heading', { name: 'section.title' });
        expect(Boolean(screen.queryByRole('heading', { name: 'productTour.journey.title' }))).toBe(scenario.journeys);
        expect(Boolean(screen.queryByRole('heading', { name: 'productTour.counsellorAccounts.title' }))).toBe(
            scenario.invites,
        );
    });

    it('passes the current step of the matching tour version when continuing', async () => {
        vi.mocked(versionedTourProgressRepository.getProgress).mockResolvedValueOnce([
            {
                tourId: 'section-tour',
                tourVersion: 1,
                surface: 'admin',
                status: 'in_progress',
                currentStepId: 'step-two',
            },
        ]);
        renderSection();

        fireEvent.click(await screen.findByRole('button', { name: 'productTour.overview.action.continue' }));

        expect(tourLaunchStore.getSnapshot().request).toEqual(
            expect.objectContaining({
                tourId: 'section-tour',
                resumeStepId: 'step-two',
            }),
        );
    });
});
