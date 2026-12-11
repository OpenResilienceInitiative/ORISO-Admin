import React from 'react';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import routePathNames from '../../appConfig';
import { ProductTourAdapter } from './ProductTourAdapter';
import {
    agencyLegalTour,
    counsellorAccountsTour,
    editAccountsTour,
    tenantAdminsTour,
    tenantLegalTour,
} from './tours/tenantAdminTours';
import { FIRST_AGENCY_PARAM } from './tourRouteParams';
import type { TourDefinition, TourEvent } from './types';

interface CapturedJoyrideProps {
    run: boolean;
    stepIndex: number;
    steps: any[];
    onEvent: (data: any) => void;
    tooltipComponent?: any;
    locale?: any;
    disableScrolling?: boolean;
}

let joyrideProps: CapturedJoyrideProps | null = null;

vi.mock('react-joyride', async () => {
    const actual: any = await vi.importActual('react-joyride');
    return {
        ...actual,
        Joyride: (props: any) => {
            joyrideProps = props;
            return null;
        },
    };
});

const tour: TourDefinition = {
    id: 'test-tour',
    version: 1,
    surface: 'frontend',
    audiences: ['consultant'],
    titleKey: 'tour.title',
    summaryKey: 'tour.summary',
    steps: [
        {
            id: 'intro',
            target: '',
            placement: 'center',
            titleKey: 't0',
            contentKey: 'c0',
        },
        {
            id: 'second',
            route: '/second',
            target: 'second-target',
            titleKey: 't1',
            contentKey: 'c1',
        },
        {
            id: 'third',
            route: '/third',
            target: 'third-target',
            titleKey: 't2',
            contentKey: 'c2',
        },
    ],
};

const LocationProbe = ({ onPath }: { onPath: (path: string) => void }) => {
    const location = useLocation();
    onPath(location.pathname + location.search);
    return null;
};

const renderAdapter = (over: Partial<React.ComponentProps<typeof ProductTourAdapter>> = {}, initialPath = '/') => {
    const events: Array<{ event: TourEvent; stepId?: string }> = [];
    const paths: string[] = [];
    const onTerminal = vi.fn(() => Promise.resolve());
    const utils = render(
        <MemoryRouter initialEntries={[initialPath]}>
            <LocationProbe onPath={(p) => paths.push(p)} />
            <Routes>
                <Route
                    path="*"
                    element={
                        <ProductTourAdapter
                            tour={tour}
                            active
                            paused={false}
                            targetTimeoutMs={80}
                            onEvent={(event, step) => events.push({ event, stepId: step?.id })}
                            onTerminalStatus={onTerminal}
                            {...over}
                        />
                    }
                />
            </Routes>
        </MemoryRouter>,
    );
    return { events, paths, onTerminal, ...utils };
};

afterEach(() => {
    cleanup();
    joyrideProps = null;
    document.body.innerHTML = '';
    vi.clearAllMocks();
});

describe('ProductTourAdapter', () => {
    it('renders joyride in controlled mode with mapped steps', async () => {
        renderAdapter();

        await waitFor(() => expect(joyrideProps).not.toBeNull());
        expect(joyrideProps!.steps).toHaveLength(3);
        expect(joyrideProps!.steps[0].target).toBe('body');
        expect(joyrideProps!.stepIndex).toBe(0);
        expect(joyrideProps!.run).toBe(true);
    });

    it('never scrolls the fixed-viewport app window', async () => {
        renderAdapter();

        await waitFor(() => expect(joyrideProps).not.toBeNull());
        expect((joyrideProps as any).options.skipScroll).toBe(true);
    });

    it('does not run while paused', async () => {
        renderAdapter({ paused: true });

        await waitFor(() => expect(joyrideProps).not.toBeNull());
        expect(joyrideProps!.run).toBe(false);
    });

    it('navigates to the next step route and advances only once its target exists', async () => {
        const el = document.createElement('div');
        el.setAttribute('data-tour-target', 'second-target');
        document.body.appendChild(el);

        const { paths } = renderAdapter();
        await waitFor(() => expect(joyrideProps).not.toBeNull());

        act(() => {
            joyrideProps!.onEvent({
                action: 'next',
                index: 0,
                status: 'running',
                type: 'step:after',
            });
        });

        await waitFor(() => expect(joyrideProps!.stepIndex).toBe(1));
        expect(paths).toContain('/second');
    });

    it('records target_missing and skips ahead when a target never appears', async () => {
        const el = document.createElement('div');
        el.setAttribute('data-tour-target', 'third-target');
        document.body.appendChild(el);

        const { events, paths } = renderAdapter();
        await waitFor(() => expect(joyrideProps).not.toBeNull());

        // advance to step 1 whose target is missing -> should end on step 2
        act(() => {
            joyrideProps!.onEvent({
                action: 'next',
                index: 0,
                status: 'running',
                type: 'step:after',
            });
        });

        await waitFor(() => expect(joyrideProps!.stepIndex).toBe(2), {
            timeout: 3000,
        });
        expect(events.some((e) => e.event === 'target_missing' && e.stepId === 'second')).toBe(true);
        expect(paths).toContain('/third');
    });

    it('leaves a skipped step out of the counter, so it does not jump', async () => {
        const el = document.createElement('div');
        el.setAttribute('data-tour-target', 'third-target');
        document.body.appendChild(el);

        renderAdapter();
        await waitFor(() => expect(joyrideProps).not.toBeNull());
        expect(joyrideProps!.steps[0].data.progress).toEqual({ position: 0, total: 3 });

        act(() => {
            joyrideProps!.onEvent({ action: 'next', index: 0, status: 'running', type: 'step:after' });
        });
        await waitFor(() => expect(joyrideProps!.stepIndex).toBe(2), { timeout: 3000 });

        // "Schritt 2 von 2", not "Schritt 3 von 3" after showing step 1.
        expect(joyrideProps!.steps[2].data.progress).toEqual({ position: 1, total: 2 });
    });

    it('persists completed through the terminal callback', async () => {
        const { onTerminal } = renderAdapter();
        await waitFor(() => expect(joyrideProps).not.toBeNull());

        act(() => {
            joyrideProps!.onEvent({
                action: 'next',
                index: 2,
                status: 'running',
                type: 'step:after',
            });
        });

        await waitFor(() =>
            expect(onTerminal).toHaveBeenCalledWith(
                expect.objectContaining({
                    tourId: 'test-tour',
                    tourVersion: 1,
                    status: 'completed',
                }),
            ),
        );
    });

    it('waits for a delayed first-step target before running joyride', async () => {
        const delayedTour: TourDefinition = {
            ...tour,
            steps: [
                {
                    id: 'late-first',
                    target: 'late-first-target',
                    titleKey: 't0',
                    contentKey: 'c0',
                },
            ],
        };
        renderAdapter({ tour: delayedTour });
        await waitFor(() => expect(joyrideProps).not.toBeNull());
        expect(joyrideProps!.run).toBe(false);

        const el = document.createElement('div');
        el.setAttribute('data-tour-target', 'late-first-target');
        document.body.appendChild(el);

        await waitFor(() => expect(joyrideProps!.run).toBe(true), {
            timeout: 3000,
        });
        expect(joyrideProps!.stepIndex).toBe(0);
    });

    it('persists skipped when the user closes the tour mid-way', async () => {
        const { onTerminal } = renderAdapter();
        await waitFor(() => expect(joyrideProps).not.toBeNull());

        act(() => {
            joyrideProps!.onEvent({
                action: 'close',
                index: 0,
                status: 'running',
                type: 'step:after',
            });
        });

        await waitFor(() => expect(onTerminal).toHaveBeenCalledWith(expect.objectContaining({ status: 'skipped' })));
        expect(joyrideProps!.run).toBe(false);
    });

    it('reports an abort when no step of the tour can be presented', async () => {
        const onAbort = vi.fn();
        const unreachableTour: TourDefinition = {
            ...tour,
            steps: [{ id: 'gone', target: 'never-rendered', titleKey: 't0', contentKey: 'c0' }],
        };
        const { onTerminal } = renderAdapter({ tour: unreachableTour, onAbort });

        await waitFor(() => expect(onAbort).toHaveBeenCalledTimes(1));
        expect(onTerminal).not.toHaveBeenCalled();
    });
});

describe('ProductTourAdapter click steps (advanceOn)', () => {
    const clickTour: TourDefinition = {
        ...tour,
        id: 'click-tour',
        steps: [
            { id: 'press', target: 'press-target', advanceOn: { type: 'click' }, titleKey: 't0', contentKey: 'c0' },
            { id: 'after', target: 'after-target', titleKey: 't1', contentKey: 'c1' },
            { id: 'last', target: 'last-target', titleKey: 't2', contentKey: 'c2' },
        ],
    };

    const mountTargets = () => {
        document.body.insertAdjacentHTML(
            'beforeend',
            '<button data-tour-target="press-target">Neu</button><div data-tour-target="after-target"></div>' +
                '<div data-tour-target="last-target"></div><button id="elsewhere">x</button>',
        );
    };

    const started = async () => {
        await waitFor(() => expect(joyrideProps?.run).toBe(true));
        expect(joyrideProps!.stepIndex).toBe(0);
    };

    it('advances exactly once when the admin clicks the target, also on a double click', async () => {
        mountTargets();
        renderAdapter({ tour: clickTour });
        await started();

        const target = document.querySelector<HTMLElement>('[data-tour-target="press-target"]')!;
        act(() => {
            target.click();
            target.click();
        });

        await waitFor(() => expect(joyrideProps!.stepIndex).toBe(1));
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
        expect(joyrideProps!.stepIndex).toBe(1);
    });

    it('still advances when the click removes the target (navigation)', async () => {
        mountTargets();
        renderAdapter({ tour: clickTour });
        await started();

        const target = document.querySelector<HTMLElement>('[data-tour-target="press-target"]')!;
        target.addEventListener('click', () => target.remove());
        act(() => target.click());

        await waitFor(() => expect(joyrideProps!.stepIndex).toBe(1));
    });

    it('ignores clicks elsewhere on the page', async () => {
        mountTargets();
        renderAdapter({ tour: clickTour });
        await started();

        act(() => document.getElementById('elsewhere')!.click());
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
        expect(joyrideProps!.stepIndex).toBe(0);
    });

    it('drops a pending advance when the tour is closed right after the click', async () => {
        mountTargets();
        const { onTerminal } = renderAdapter({ tour: clickTour });
        await started();

        act(() => {
            document.querySelector<HTMLElement>('[data-tour-target="press-target"]')!.click();
            joyrideProps!.onEvent({ action: 'close', index: 0, status: 'running', type: 'step:after' });
        });

        await waitFor(() => expect(onTerminal).toHaveBeenCalledWith(expect.objectContaining({ status: 'skipped' })));
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
        expect(joyrideProps!.run).toBe(false);
        expect(joyrideProps!.stepIndex).toBe(0);
    });

    it('does not navigate when the tour is closed while the next route is still resolving', async () => {
        mountTargets();
        let finishResolve: (route: string) => void = () => {};
        const resolveRoute = vi.fn(
            () =>
                new Promise<string>((resolve) => {
                    finishResolve = resolve;
                }),
        );
        const routedTour: TourDefinition = {
            ...clickTour,
            steps: clickTour.steps.map((step) => (step.id === 'after' ? { ...step, route: ':firstAgencyId' } : step)),
        };
        const { paths } = renderAdapter({ tour: routedTour, resolveRoute });
        await started();

        act(() => document.querySelector<HTMLElement>('[data-tour-target="press-target"]')!.click());
        await waitFor(() => expect(resolveRoute).toHaveBeenCalled());
        act(() => joyrideProps!.onEvent({ action: 'close', index: 0, status: 'running', type: 'step:after' }));
        await act(async () => finishResolve('/agency/7/general'));
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });

        expect(paths).not.toContain('/agency/7/general');
        expect(joyrideProps!.run).toBe(false);
    });

    it('pulses the control while the step waits and stops when it moves on', async () => {
        mountTargets();
        renderAdapter({ tour: clickTour });
        await started();

        const target = document.querySelector<HTMLElement>('[data-tour-target="press-target"]')!;
        await waitFor(() => expect(target.hasAttribute('data-tour-pulse')).toBe(true));
        act(() => target.click());
        await waitFor(() => expect(joyrideProps!.stepIndex).toBe(1));
        expect(target.hasAttribute('data-tour-pulse')).toBe(false);
    });
});

describe('resuming a saved exercise', () => {
    it('reopens the route for the saved step even when the step inherits its route', async () => {
        const { paths, onTerminal } = renderAdapter({
            tour: {
                ...tour,
                steps: [
                    { ...tour.steps[0], route: '/account' },
                    { ...tour.steps[1], route: undefined, target: '' },
                ],
            },
            resumeStepId: 'second',
        });
        await waitFor(() => expect(joyrideProps).toMatchObject({ run: true, stepIndex: 1 }));
        expect(paths).toContain('/account');
        expect(onTerminal).not.toHaveBeenCalled();
    });

    it('resumes the tenant-admin list on its actual route', async () => {
        const destination = document.createElement('a');
        destination.setAttribute('data-tour-target', 'tab-tenant-admins');
        document.body.appendChild(destination);
        const { paths, onTerminal } = renderAdapter({ tour: tenantAdminsTour, resumeStepId: 'list' });

        const listIndex = tenantAdminsTour.steps.findIndex((step) => step.id === 'list');
        await waitFor(() => expect(joyrideProps).toMatchObject({ run: true, stepIndex: listIndex }));
        expect(paths.at(-1)).toBe(routePathNames.tenantAdmins);
        expect(onTerminal).not.toHaveBeenCalled();
    });

    it('replays opening an account before resuming the edit step', async () => {
        const account = document.createElement('a');
        account.setAttribute('data-tour-target', 'users-row-edit');
        document.body.appendChild(account);
        const { paths, onTerminal } = renderAdapter({ tour: editAccountsTour, resumeStepId: 'edit' });

        const openingIndex = editAccountsTour.steps.findIndex((step) => step.id === 'open-account');
        await waitFor(() => expect(joyrideProps).toMatchObject({ run: true, stepIndex: openingIndex }));
        expect(paths.at(-1)).toBe(routePathNames.consultants);

        const edit = document.createElement('button');
        edit.setAttribute('data-tour-target', 'user-edit');
        document.body.appendChild(edit);
        act(() => account.click());
        await waitFor(() => expect(joyrideProps).toMatchObject({ stepIndex: openingIndex + 1 }));
        expect(onTerminal).not.toHaveBeenCalled();
    });

    it('keeps the already-open account detail when its edit target is visible', async () => {
        const editor = document.createElement('button');
        editor.setAttribute('data-tour-target', 'user-edit');
        document.body.appendChild(editor);
        const accountPath = `${routePathNames.consultants}/42`;
        const { paths, onTerminal } = renderAdapter({ tour: editAccountsTour, resumeStepId: 'edit' }, accountPath);

        const editIndex = editAccountsTour.steps.findIndex((step) => step.id === 'edit');
        await waitFor(() => expect(joyrideProps).toMatchObject({ run: true, stepIndex: editIndex }));
        expect(paths.every((path) => path === accountPath)).toBe(true);
        expect(onTerminal).not.toHaveBeenCalled();
    });

    it('continues to honor the saved step’s explicit route', async () => {
        const target = document.createElement('button');
        target.setAttribute('data-tour-target', 'third-target');
        document.body.appendChild(target);
        const { paths } = renderAdapter({ resumeStepId: 'third' }, '/account');

        await waitFor(() => expect(joyrideProps).toMatchObject({ run: true, stepIndex: 2 }));
        expect(paths.at(-1)).toBe('/third');
    });

    it.each([
        ['provider', tenantLegalTour, `${routePathNames.themeSettings}/legal`, 'legal-imprint', false],
        [
            'provider with a previously folded tile',
            tenantLegalTour,
            `${routePathNames.themeSettings}/legal`,
            'legal-imprint',
            true,
        ],
        ['centre', agencyLegalTour, `${routePathNames.agency}/42/legal-settings`, 'agency-legal-imprint', false],
    ] as const)(
        'reopens the closed imprint and resumes %s comparison',
        async (_scope, legalTour, path, tileTarget, mounted) => {
            const tile = document.createElement('section');
            tile.setAttribute('data-tour-target', tileTarget);
            const opener = document.createElement('button');
            opener.setAttribute('data-tour-target', `${tileTarget}-open`);
            tile.appendChild(opener);
            const editor = document.createElement('div');
            editor.setAttribute('inert', '');
            editor.setAttribute('aria-hidden', 'true');
            const tools = document.createElement('div');
            tools.setAttribute('data-tour-target', 'legal-tools');
            editor.appendChild(tools);
            if (mounted) tile.appendChild(editor);
            opener.addEventListener('click', () => {
                opener.removeAttribute('data-tour-target');
                editor.removeAttribute('inert');
                editor.setAttribute('aria-hidden', 'false');
                if (!mounted) tile.appendChild(editor);
            });
            document.body.appendChild(tile);
            const resolveRoute = async (route: string) => route.replace(FIRST_AGENCY_PARAM, '42');
            const { paths, onTerminal } = renderAdapter({ tour: legalTour, resumeStepId: 'compare', resolveRoute });

            const openerIndex = legalTour.steps.findIndex((step) => step.id === 'open-imprint');
            await waitFor(() => expect(joyrideProps).toMatchObject({ run: true, stepIndex: openerIndex }));
            expect(paths.at(-1)).toBe(path);
            expect(tile.contains(tools)).toBe(mounted);

            act(() => opener.click());
            const compareIndex = legalTour.steps.findIndex((step) => step.id === 'compare');
            await waitFor(() => expect(joyrideProps).toMatchObject({ run: true, stepIndex: compareIndex }));
            expect(joyrideProps?.steps[compareIndex].data.preview).toBe('legal-template-compare');
            expect(onTerminal).not.toHaveBeenCalled();
        },
    );

    it.each([
        ['agency-adopt', 'legal-proposal-adopt'],
        ['agency-department', 'legal-department'],
    ] as const)(
        'reopens the closed centre imprint and resumes %s in the legal-texts tour',
        async (stepId, innerTarget) => {
            const tile = document.createElement('section');
            tile.setAttribute('data-tour-target', 'agency-legal-imprint');
            const opener = document.createElement('button');
            opener.setAttribute('data-tour-target', 'agency-legal-imprint-open');
            tile.appendChild(opener);
            const editor = document.createElement('div');
            const inner = document.createElement('div');
            inner.setAttribute('data-tour-target', innerTarget);
            editor.appendChild(inner);
            opener.addEventListener('click', () => {
                opener.removeAttribute('data-tour-target');
                tile.appendChild(editor);
            });
            document.body.appendChild(tile);
            const resolveRoute = async (route: string) => route.replace(FIRST_AGENCY_PARAM, '42');
            const { paths, onTerminal } = renderAdapter({ tour: tenantLegalTour, resumeStepId: stepId, resolveRoute });

            const openerIndex = tenantLegalTour.steps.findIndex((step) => step.id === 'agency-open-imprint');
            await waitFor(() => expect(joyrideProps).toMatchObject({ run: true, stepIndex: openerIndex }));
            expect(paths.at(-1)).toBe(`${routePathNames.agency}/42/legal-settings`);

            act(() => opener.click());
            const savedIndex = tenantLegalTour.steps.findIndex((step) => step.id === stepId);
            await waitFor(() => expect(joyrideProps).toMatchObject({ run: true, stepIndex: savedIndex }));
            expect(onTerminal).not.toHaveBeenCalled();
        },
    );

    it.each(['unmounted', 'hidden'])('replays the send-menu opener when its saved panel is %s', async (closedState) => {
        const panel = document.createElement('div');
        panel.setAttribute('data-tour-target', 'invite-send');
        const opener = document.createElement('button');
        opener.setAttribute('data-tour-target', 'split-menu');
        panel.appendChild(opener);
        document.body.appendChild(panel);
        const dropdown = document.createElement('div');
        const menu = document.createElement('div');
        menu.setAttribute('data-tour-target', 'split-menu-list');
        dropdown.appendChild(menu);
        if (closedState === 'hidden') {
            dropdown.style.display = 'none';
            document.body.appendChild(dropdown);
        }

        const { paths, onTerminal } = renderAdapter({ tour: counsellorAccountsTour, resumeStepId: 'send-options' });

        const openingIndex = counsellorAccountsTour.steps.findIndex((step) => step.id === 'send-menu');
        await waitFor(() => expect(joyrideProps).toMatchObject({ run: true, stepIndex: openingIndex }));
        expect(paths.at(-1)).toBe(routePathNames.linksCounsellor);

        dropdown.style.display = '';
        document.body.appendChild(dropdown);
        act(() => opener.click());
        await waitFor(() => expect(joyrideProps).toMatchObject({ stepIndex: openingIndex + 1 }));
        expect(onTerminal).not.toHaveBeenCalled();
    });
});
