import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { snackbar } from '../Snackbar';
import { UserRole } from '../../enums/UserRole';
import { useUserRoles } from '../../hooks/useUserRoles.hook';
import { TourConnectionsContext } from './TourConnectionsContext';
import { TourHost } from './TourHost';
import { tourLaunchStore } from './tourLaunchStore';
import { versionedTourProgressRepository } from './versionedTourProgressRepository';
import type { TourDefinition, TourProgress } from './types';

const adapterMounts = vi.hoisted(() => ({ count: 0 }));
const adapterProps = vi.hoisted(() => ({ current: null as any }));
vi.mock('../../hooks/useUserRoles.hook', () => ({ useUserRoles: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

vi.mock('./ProductTourAdapter', async () => {
    const { useContext, useEffect } = await import('react');
    return {
        ProductTourAdapter: (props: any) => {
            adapterProps.current = props;
            useEffect(() => {
                adapterMounts.count += 1;
            }, []);
            const connections = useContext(TourConnectionsContext);
            const stepIndex = Math.max(
                0,
                props.tour.steps.findIndex((step: TourDefinition['steps'][number]) => step.id === props.resumeStepId),
            );
            return (
                <div data-testid="tour-adapter">
                    {props.tour.id}
                    {connections?.related.map(({ tour }) => (
                        <button type="button" key={tour.id} onClick={() => connections.leaveStep(stepIndex, tour.id)}>
                            {tour.id}
                        </button>
                    ))}
                    <button type="button" onClick={() => connections?.leaveStep(stepIndex)}>
                        Overview
                    </button>
                </div>
            );
        },
    };
});

vi.mock('./versionedTourProgressRepository', () => ({
    versionedTourProgressRepository: { saveProgress: vi.fn(), getProgress: vi.fn(() => Promise.resolve([])) },
}));

const tour: TourDefinition = {
    id: 'host-tour',
    version: 2,
    surface: 'admin',
    audiences: ['tenant_admin'],
    titleKey: 'title',
    summaryKey: 'summary',
    steps: [{ id: 'welcome', target: '', placement: 'center', titleKey: 't', contentKey: 'c' }],
};

const progress: TourProgress = { tourId: 'host-tour', tourVersion: 2, status: 'completed', currentStepId: 'welcome' };
const progressSaveError = { title: 'productTour.overview.title', description: 'addons.error.save' };

const followUpTour = { ...tour, id: 'follow-up-tour', audiences: ['tenant_admin'] } satisfies TourDefinition;
const tourWithFollowUp: TourDefinition = {
    ...tour,
    audiences: ['tenant_admin'],
    followUp: { tourId: followUpTour.id, labelKey: 'follow-up-label', requiredLinksTab: 'counsellor' },
};
const tenantAdmin: ReturnType<typeof useUserRoles> = {
    roles: [UserRole.TenantAdmin],
    hasRole: (roles) => [roles].flat().includes(UserRole.TenantAdmin),
    isSuperAdmin: false,
    isStatisticsReader: false,
    isTechnicalAccount: false,
    isCounsellor: false,
    isTenantScopedAdmin: true,
    tenantId: 1,
    tokenUnreadable: false,
};

const renderWithPages = (tours = [tour]) =>
    render(
        <MemoryRouter initialEntries={['/admin/profile']}>
            <TourHost tours={tours} />
            <Routes>
                <Route path="/admin/profile" element={<Link to="/admin/home">to home</Link>} />
                <Route path="/admin/home" element={<p>home page</p>} />
            </Routes>
        </MemoryRouter>,
    );

beforeEach(() => {
    adapterMounts.count = 0;
    adapterProps.current = null;
    vi.mocked(useUserRoles).mockReturnValue(tenantAdmin);
    vi.mocked(versionedTourProgressRepository.saveProgress).mockReset();
    vi.spyOn(snackbar, 'error').mockReturnValue('tour-progress-error');
});

afterEach(() => {
    cleanup();
    tourLaunchStore.reset();
    vi.restoreAllMocks();
});

describe('TourHost', () => {
    it('renders nothing while no tour is requested', () => {
        renderWithPages();
        expect(screen.queryByTestId('tour-adapter')).toBeNull();
    });

    it('keeps a running tour mounted across page navigation', async () => {
        renderWithPages();
        act(() => tourLaunchStore.requestLaunch('host-tour'));
        expect(screen.getByTestId('tour-adapter')).toHaveTextContent('host-tour');

        await userEvent.click(screen.getByRole('link', { name: 'to home' }));

        expect(screen.getByText('home page')).toBeInTheDocument();
        expect(screen.getByTestId('tour-adapter')).toBeInTheDocument();
        expect(adapterMounts.count).toBe(1);
    });

    it('saves the terminal progress and releases the host', async () => {
        vi.mocked(versionedTourProgressRepository.saveProgress).mockResolvedValue();
        renderWithPages();
        act(() => tourLaunchStore.requestLaunch('host-tour'));

        await act(() => adapterProps.current.onTerminalStatus(progress));

        expect(versionedTourProgressRepository.saveProgress).toHaveBeenCalledWith(progress);
        expect(screen.queryByTestId('tour-adapter')).toBeNull();
        expect(tourLaunchStore.getSnapshot().progressRevision).toBe(1);
    });

    it('releases the host even when the progress write fails', async () => {
        vi.mocked(versionedTourProgressRepository.saveProgress).mockRejectedValue(new Error('offline'));
        renderWithPages();
        act(() => tourLaunchStore.requestLaunch('host-tour'));

        await act(() => adapterProps.current.onTerminalStatus(progress));

        expect(screen.queryByTestId('tour-adapter')).toBeNull();
        expect(snackbar.error).toHaveBeenCalledExactlyOnceWith(progressSaveError);
        expect(tourLaunchStore.getSnapshot().progressRevision).toBe(0);
    });

    it('opens the permitted follow-up only after an explicit selection on completion', async () => {
        renderWithPages([tourWithFollowUp, followUpTour]);
        act(() => tourLaunchStore.requestLaunch(tour.id));
        expect(adapterProps.current.followUpLabelKey).toBe('follow-up-label');

        await act(() => adapterProps.current.onTerminalStatus(progress));
        expect(screen.queryByTestId('tour-adapter')).toBeNull();

        act(() => tourLaunchStore.requestLaunch(tour.id));
        await act(() => adapterProps.current.onTerminalStatus(progress, true));

        expect(screen.getByTestId('tour-adapter')).toHaveTextContent(followUpTour.id);
        expect(versionedTourProgressRepository.saveProgress).toHaveBeenLastCalledWith(progress);
    });

    it('omits the follow-up when the current account cannot open its invitation tab', async () => {
        vi.mocked(useUserRoles).mockReturnValue({
            ...tenantAdmin,
            roles: [UserRole.SingleTenantAdmin],
            hasRole: (roles) => [roles].flat().includes(UserRole.SingleTenantAdmin),
        });
        renderWithPages([tourWithFollowUp, followUpTour]);
        act(() => tourLaunchStore.requestLaunch(tour.id));

        expect(adapterProps.current.followUpLabelKey).toBeUndefined();
        await act(() => adapterProps.current.onTerminalStatus(progress, true));
        expect(screen.queryByTestId('tour-adapter')).toBeNull();
    });

    it('keeps a new request if the previous completion is still saving', async () => {
        let finishSaving: () => void = () => {};
        vi.mocked(versionedTourProgressRepository.saveProgress).mockImplementation(
            () =>
                new Promise<void>((resolve) => {
                    finishSaving = resolve;
                }),
        );
        renderWithPages([tourWithFollowUp, followUpTour]);
        act(() => tourLaunchStore.requestLaunch(tour.id));
        let complete = Promise.resolve();
        act(() => {
            complete = adapterProps.current.onTerminalStatus(progress, true);
        });
        act(() => tourLaunchStore.requestLaunch(tour.id));
        const nextRun = tourLaunchStore.getSnapshot().request;

        await act(async () => {
            finishSaving();
            await complete;
        });

        expect(tourLaunchStore.getSnapshot().request).toBe(nextRun);
    });

    it('releases the host without saving when the tour closes with no presentable step', () => {
        renderWithPages();
        act(() => tourLaunchStore.requestLaunch('host-tour'));

        act(() => adapterProps.current.onAbort());

        expect(screen.queryByTestId('tour-adapter')).toBeNull();
        expect(versionedTourProgressRepository.saveProgress).not.toHaveBeenCalled();
    });

    it('drops a request for a tour it does not know', async () => {
        renderWithPages();
        act(() => tourLaunchStore.requestLaunch('unknown-tour'));

        await waitFor(() => expect(tourLaunchStore.getSnapshot().request).toBeNull());
        expect(screen.queryByTestId('tour-adapter')).toBeNull();
    });
});

describe('exploring a related tour', () => {
    const source: TourDefinition = {
        ...tourWithFollowUp,
        id: 'tenant-admins-add',
        steps: [...tour.steps, { ...tour.steps[0], id: 'checkpoint' }, { ...tour.steps[0], id: 'done' }],
    };
    const destination: TourDefinition = { ...followUpTour, id: 'counsellor-accounts' };

    it('refuses a directly requested invite tour when the account cannot use the invite tab', async () => {
        vi.mocked(useUserRoles).mockReturnValue({
            ...tenantAdmin,
            hasRole: (roles) => [roles].flat().includes(UserRole.SingleTenantAdmin),
        });
        renderWithPages([source, destination]);
        act(() => tourLaunchStore.requestLaunch(destination.id));
        await waitFor(() => expect(tourLaunchStore.getSnapshot().request).toBeNull());
        expect(screen.queryByTestId('tour-adapter')).toBeNull();
    });

    it('saves the current step for resuming and starts the chosen tour', async () => {
        vi.mocked(versionedTourProgressRepository.saveProgress).mockResolvedValue();
        renderWithPages([source, destination]);
        act(() => tourLaunchStore.requestLaunch(source.id));
        await userEvent.click(screen.getByRole('button', { name: destination.id }));
        await waitFor(() => expect(tourLaunchStore.getSnapshot().request?.tourId).toBe(destination.id));
        expect(versionedTourProgressRepository.saveProgress).toHaveBeenCalledWith({
            tourId: source.id,
            tourVersion: source.version,
            currentStepId: 'welcome',
            status: 'in_progress',
        });
    });

    it.each([
        { outcome: 'succeeds', fails: false },
        { outcome: 'fails', fails: true },
    ])('writes the newer checkpoint after the pending write $outcome', async ({ fails }) => {
        let settle = () => {};
        const save = vi.mocked(versionedTourProgressRepository.saveProgress);
        save.mockImplementationOnce(
            () =>
                new Promise<void>((resolve, reject) => {
                    settle = () => {
                        if (fails) reject(new Error('offline'));
                        else resolve();
                    };
                }),
        ).mockResolvedValueOnce();

        renderWithPages([source, destination]);
        act(() => tourLaunchStore.requestLaunch(source.id));
        await userEvent.click(screen.getByRole('button', { name: destination.id }));
        expect(tourLaunchStore.getSnapshot().request?.tourId).toBe(destination.id);
        act(() => tourLaunchStore.requestLaunch(source.id, 'checkpoint'));
        await userEvent.click(screen.getByRole('button', { name: destination.id }));
        const nextRun = tourLaunchStore.getSnapshot().request;
        expect(nextRun?.tourId).toBe(destination.id);
        expect(save).toHaveBeenCalledExactlyOnceWith({
            tourId: source.id,
            tourVersion: source.version,
            status: 'in_progress',
            currentStepId: 'welcome',
        });
        expect(tourLaunchStore.getSnapshot().progressRevision).toBe(0);

        await act(async () => {
            settle();
        });
        expect(save).toHaveBeenCalledTimes(2);
        expect(save).toHaveBeenNthCalledWith(2, {
            tourId: source.id,
            tourVersion: source.version,
            status: 'in_progress',
            currentStepId: 'checkpoint',
        });
        expect(tourLaunchStore.getSnapshot().request).toBe(nextRun);
        expect(tourLaunchStore.getSnapshot().progressRevision).toBe(fails ? 1 : 2);
        if (fails) expect(snackbar.error).toHaveBeenCalledExactlyOnceWith(progressSaveError);
        else expect(snackbar.error).not.toHaveBeenCalled();
    });
});
