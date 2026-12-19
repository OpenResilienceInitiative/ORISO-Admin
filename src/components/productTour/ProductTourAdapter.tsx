import * as React from 'react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ACTIONS, EVENTS, Joyride, STATUS } from 'react-joyride';
import type { EventData } from 'react-joyride';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    effectivePlacement,
    initialTourRunState,
    mapStepsToJoyride,
    reduceTourCallback,
    targetWaitMs,
    tourTargetSelector,
    TourRunState,
} from './tourEngine';
import { resetWindowScroll, revealTarget, waitForStableTarget, waitForTarget } from './targetReadiness';
import type { TourDefinition, TourEvent, TourPlacement, TourProgress, TourStep } from './types';

/** Set on the control a click step waits for; productTour.less makes it pulse. */
export const TOUR_PULSE_ATTRIBUTE = 'data-tour-pulse';

export interface ProductTourAdapterProps {
    tour: TourDefinition;
    /** All app-level gates passed; the adapter renders nothing when false. */
    active: boolean;
    resumeStepId?: string;
    /** A higher-priority blocking surface (e.g. the 2FA dialog) is visible. */
    paused?: boolean;
    /** Bounded wait for a step target before it is skipped as missing. */
    targetTimeoutMs?: number;
    onEvent?: (event: TourEvent, step?: TourStep) => void;
    /** Called exactly once when the tour reaches completed or skipped. */
    onTerminalStatus?: (progress: TourProgress, followUpSelected?: boolean) => void | Promise<void>;
    followUpLabelKey?: string;
    tooltipComponent?: React.ComponentType<any>;
    /**
     * Called when the tour closes WITHOUT a terminal status because no
     * presentable step is left (every remaining target is missing). The host
     * releases itself; nothing is persisted, so the tour stays resumable.
     */
    onAbort?: () => void;
    /**
     * Fills placeholders in a step route (e.g. the first counselling centre).
     * Resolving to `undefined` skips the step like a missing target.
     */
    resolveRoute?: (route: string) => Promise<string | undefined>;
}

const DEFAULT_TARGET_TIMEOUT_MS = 4000;

// Folded document tiles can keep their editor mounted under an inert body.
const resumeTargetSelector = (target: string) =>
    `${tourTargetSelector(target)}:not([inert], [inert] *, [aria-hidden="true"], [aria-hidden="true"] *)`;

/** Set on `<body>` while a tour step shows. */
export const TOUR_RUNNING_BODY_CLASS = 'productTour--running';

export const ProductTourAdapter = ({
    tour,
    active,
    resumeStepId,
    paused = false,
    targetTimeoutMs = DEFAULT_TARGET_TIMEOUT_MS,
    onEvent,
    onTerminalStatus,
    followUpLabelKey,
    tooltipComponent,
    onAbort,
    resolveRoute,
}: ProductTourAdapterProps) => {
    const { t: translate } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();

    // Joyride starts only after the first step's route and target are ready,
    // so every step follows the same preparation flow.
    const [runState, setRunState] = useState<TourRunState>(initialTourRunState);
    // The index Joyride actually shows; advanced only after route + target
    // for that step are ready.
    const [readyIndex, setReadyIndex] = useState(0);
    // Per-step placement corrections measured against the real target size
    // (a full-viewport target falls back to a centered tooltip).
    const [placementOverrides, setPlacementOverrides] = useState<Record<number, TourPlacement | undefined>>({});
    // Steps passed over because their target is missing here (optional anchors,
    // empty lists). The counter leaves them out, so "Schritt 5 von 12" never jumps.
    const [skippedSteps, setSkippedSteps] = useState<ReadonlySet<number>>(() => new Set());

    // Callback handling reads and writes through this ref so side effects
    // (events, navigation, persistence) never live inside a React state
    // updater, which may replay updaters and duplicate them.
    const runStateRef = useRef<TourRunState>(runState);
    const startedAtRef = useRef<string | undefined>(undefined);
    const terminalReportedRef = useRef(false);
    const followUpSelectedRef = useRef(false);
    const prepareTokenRef = useRef(0);
    const startedPreparingRef = useRef(false);
    const resumeReplayRef = useRef<{ openerIndex: number; savedIndex: number } | undefined>(undefined);
    const locationRef = useRef(location);
    locationRef.current = location;

    const applyRunState = useCallback((next: TourRunState) => {
        runStateRef.current = next;
        setRunState(next);
    }, []);

    const { steps } = tour;
    const joyrideSteps = useMemo(() => {
        const mapped = mapStepsToJoyride(steps);
        const total = mapped.length - skippedSteps.size;
        return mapped.map((step, index) => {
            const skippedBefore = [...skippedSteps].filter((skipped) => skipped < index).length;
            return {
                ...step,
                ...(placementOverrides[index] && { placement: placementOverrides[index] }),
                data: {
                    ...step.data,
                    progress: { position: index - skippedBefore, total },
                    ...(followUpLabelKey &&
                        index === mapped.length - 1 && {
                            followUp: {
                                labelKey: followUpLabelKey,
                                select: () => {
                                    followUpSelectedRef.current = true;
                                },
                            },
                        }),
                },
            };
        });
    }, [followUpLabelKey, placementOverrides, skippedSteps, steps]);

    const emit = useCallback(
        (event: TourEvent, step?: TourStep) => {
            onEvent?.(event, step);
        },
        [onEvent],
    );

    const reportTerminal = useCallback(
        (status: 'completed' | 'skipped', currentStepId?: string) => {
            if (terminalReportedRef.current) {
                return;
            }
            terminalReportedRef.current = true;
            const progress: TourProgress = {
                tourId: tour.id,
                tourVersion: tour.version,
                status,
                currentStepId,
                startedAt: startedAtRef.current,
                completedAt: new Date().toISOString(),
            };
            const result =
                status === 'completed' && followUpSelectedRef.current
                    ? onTerminalStatus?.(progress, true)
                    : onTerminalStatus?.(progress);
            Promise.resolve(result).catch(() => {
                // A failed write must not crash the tour surface; the caller
                // owns retry/reporting semantics.
                terminalReportedRef.current = false;
            });
        },
        [onTerminalStatus, tour.id, tour.version],
    );

    const markSkipped = useCallback((index: number, skipped: boolean) => {
        setSkippedSteps((current) => {
            if (current.has(index) === skipped) {
                return current;
            }
            const next = new Set(current);
            if (skipped) {
                next.add(index);
            } else {
                next.delete(index);
            }
            return next;
        });
    }, []);

    /**
     * Makes step `index` presentable: navigates to its route when needed and
     * waits (bounded) for its target. A missing target is skipped safely in
     * the direction of travel; if no presentable step remains the tour closes
     * without completion. Resolves true when a step became presentable.
     */
    const prepareStep = useCallback(
        async function prepare(
            index: number,
            direction: 1 | -1 = 1,
            initialRoute?: string,
            resumeViaIndex?: number,
        ): Promise<boolean> {
            prepareTokenRef.current += 1;
            const token = prepareTokenRef.current;
            /* eslint-disable no-await-in-loop, no-continue -- steps are prepared strictly sequentially; a skipped target falls through to the neighboring step */
            for (let i = index; i >= 0 && i < steps.length; i += direction) {
                const step = steps[i];
                let navigated = false;
                let stepRoute = step.route ?? (i === index ? initialRoute : undefined);
                if (!step.route && stepRoute && step.target) {
                    // The preceding route is a fallback. A visible saved target
                    // can already be on the current page (e.g. an account detail).
                    const targetIsHere = await waitForTarget(resumeTargetSelector(step.target), {
                        timeoutMs: 0,
                        visible: true,
                    });
                    if (prepareTokenRef.current !== token) {
                        return false;
                    }
                    if (targetIsHere) stepRoute = undefined;
                }
                if (stepRoute) {
                    const route = resolveRoute ? await resolveRoute(stepRoute) : stepRoute;
                    if (prepareTokenRef.current !== token) {
                        return false;
                    }
                    if (!route) {
                        emit('target_missing', step);
                        markSkipped(i, true);
                        continue;
                    }
                    const current = locationRef.current.pathname + locationRef.current.search;
                    if (current !== route) {
                        navigate(route);
                        navigated = true;
                    }
                }
                if (step.target) {
                    const replayOpener = i === index ? resumeViaIndex : undefined;
                    const selector =
                        replayOpener === undefined
                            ? tourTargetSelector(step.target)
                            : resumeTargetSelector(step.target);
                    const found = await waitForTarget(selector, {
                        timeoutMs: targetWaitMs(step, navigated && replayOpener === undefined, targetTimeoutMs),
                        visible: replayOpener !== undefined,
                    });
                    if (prepareTokenRef.current !== token) {
                        return false;
                    }
                    if (!found) {
                        if (replayOpener !== undefined) {
                            resumeReplayRef.current = { openerIndex: replayOpener, savedIndex: i };
                            return prepare(replayOpener);
                        }
                        emit('target_missing', step);
                        markSkipped(i, true);
                        continue;
                    }
                    await waitForStableTarget(tourTargetSelector(step.target));
                    if (prepareTokenRef.current !== token) {
                        return false;
                    }
                    revealTarget(tourTargetSelector(step.target));
                    const rect = document.querySelector(tourTargetSelector(step.target))?.getBoundingClientRect();
                    const placement = effectivePlacement(
                        step.placement ?? 'bottom',
                        rect ? { width: rect.width, height: rect.height } : null,
                        {
                            width: window.innerWidth,
                            height: window.innerHeight,
                        },
                    );
                    setPlacementOverrides((prev) => (prev[i] === placement ? prev : { ...prev, [i]: placement }));
                } else {
                    resetWindowScroll();
                }
                markSkipped(i, false);
                setReadyIndex(i);
                applyRunState({ ...runStateRef.current, stepIndex: i });
                return true;
            }
            /* eslint-enable no-await-in-loop, no-continue */
            // No presentable step left: close without recording completion.
            applyRunState({ ...runStateRef.current, run: false });
            onAbort?.();
            return false;
        },
        [applyRunState, emit, markSkipped, navigate, onAbort, resolveRoute, steps, targetTimeoutMs],
    );

    // Gate the initial run: prepare step 0 (route + target) before Joyride
    // ever positions against the page.
    useEffect(() => {
        if (!active || startedPreparingRef.current) {
            return;
        }
        startedPreparingRef.current = true;
        const initialIndex = Math.max(
            0,
            steps.findIndex((step) => step.id === resumeStepId),
        );
        const initialRoute =
            initialIndex > 0
                ? steps
                      .slice(0, initialIndex)
                      .reverse()
                      .find((step) => step.route)?.route
                : undefined;
        const resumeVia = steps[initialIndex]?.resumeVia;
        const openerIndex = steps.findIndex((step) => step.id === resumeVia && Boolean(step.advanceOn));
        const resumeViaIndex = openerIndex >= 0 && openerIndex < initialIndex ? openerIndex : undefined;
        prepareStep(initialIndex, 1, initialRoute, resumeViaIndex).then((prepared) => {
            if (prepared) {
                applyRunState({ ...runStateRef.current, run: true });
            }
        });
    }, [active, applyRunState, prepareStep, resumeStepId, steps]);

    const handleCallback = useCallback(
        (data: EventData) => {
            const stepForIndex = (index: number): TourStep | undefined => steps[index];

            const prev = runStateRef.current;
            const { state, events } = reduceTourCallback(
                prev,
                {
                    action: data.action,
                    index: data.index,
                    status: data.status,
                    type: data.type,
                },
                steps.length,
            );

            events.forEach((event) => {
                if (event === 'tour_started') {
                    startedAtRef.current = new Date().toISOString();
                }
                emit(event, stepForIndex(data.index));
            });

            if (state.status === 'completed' && events.length) {
                reportTerminal('completed', stepForIndex(data.index)?.id);
            }
            if (state.status === 'skipped' && events.includes('tour_skipped')) {
                reportTerminal('skipped', stepForIndex(data.index)?.id);
            }

            if (state.run && state.stepIndex !== prev.stepIndex) {
                // Advance asynchronously once route + target are ready; keep
                // showing the previous step until prepared.
                applyRunState({ ...state, stepIndex: prev.stepIndex });
                const replay = resumeReplayRef.current;
                resumeReplayRef.current = undefined;
                const nextIndex =
                    replay?.openerIndex === prev.stepIndex && events.includes('step_completed')
                        ? replay.savedIndex
                        : state.stepIndex;
                prepareStep(nextIndex, nextIndex < prev.stepIndex ? -1 : 1);
                return;
            }
            if (prev.run && !state.run) {
                // A pending preparation (e.g. the first-centre lookup) must not navigate after the tour closed.
                prepareTokenRef.current += 1;
            }
            applyRunState(state);
            if (prev.run && !state.run && state.status !== 'completed' && state.status !== 'skipped') {
                // Joyride lost the last target: closed without a terminal status.
                onAbort?.();
            }
        },
        [applyRunState, emit, onAbort, prepareStep, reportTerminal, steps],
    );

    // Unmounting (tour closed from outside, page left) cancels a pending preparation too.
    useEffect(
        () => () => {
            prepareTokenRef.current += 1;
        },
        [],
    );

    // A step with `advanceOn` finishes through the admin's own click instead
    // of "Weiter". It takes the same path as "Weiter" (events, progress,
    // completion), once per shown step. The callback is read through a ref so
    // the navigation the click causes cannot re-arm the listener and drop it.
    const handleCallbackRef = useRef(handleCallback);
    handleCallbackRef.current = handleCallback;
    const advancedFromRef = useRef<number | null>(null);
    useEffect(() => {
        advancedFromRef.current = null;
    }, [readyIndex]);

    const advanceFrom = useCallback((index: number) => {
        if (advancedFromRef.current === index || runStateRef.current.stepIndex !== index || !runStateRef.current.run) {
            return;
        }
        advancedFromRef.current = index;
        handleCallbackRef.current({
            action: ACTIONS.NEXT,
            index,
            status: STATUS.RUNNING,
            type: EVENTS.STEP_AFTER,
        } as EventData);
    }, []);

    const currentStep = steps[readyIndex];
    const currentAdvanceOn = currentStep?.advanceOn;
    const currentTarget = currentStep?.target;
    const listening = active && runState.run && !paused;

    useLayoutEffect(() => {
        if (!listening || !currentStep?.inertPage) {
            return undefined;
        }
        // The layout is a sibling of the tour. Inert also blocks keyboard
        // input when Joyride releases its focus trap for the practice dialog.
        const page = document.querySelector<HTMLElement>('[data-tour-page]');
        if (!page || page.hasAttribute('inert')) {
            return undefined;
        }
        page.setAttribute('inert', '');
        return () => page.removeAttribute('inert');
    }, [currentStep?.inertPage, listening]);

    // App snackbars would otherwise cover the tour card; while a step shows
    // they sit below the tour (see productTour.less).
    useEffect(() => {
        if (!listening) {
            return undefined;
        }
        document.body.classList.add(TOUR_RUNNING_BODY_CLASS);
        return () => document.body.classList.remove(TOUR_RUNNING_BODY_CLASS);
    }, [listening]);

    useEffect(() => {
        if (!listening || currentAdvanceOn?.type !== 'click') {
            return undefined;
        }
        const targetName = currentAdvanceOn.target ?? currentTarget;
        if (!targetName) {
            return undefined;
        }
        const index = readyIndex;
        const selector = tourTargetSelector(targetName);
        let timer: number | undefined;
        // Capture phase: sees the click even if the target stops propagation.
        const onClick = (event: MouseEvent) => {
            if (timer === undefined && event.target instanceof Element && event.target.closest(selector)) {
                // A macrotask later, so the target handles its own click first.
                timer = window.setTimeout(() => advanceFrom(index), 0);
            }
        };
        document.addEventListener('click', onClick, true);
        // The control to click pulses, so the admin sees where to act without
        // reading an extra line of instructions.
        const pulsed = document.querySelector(selector);
        pulsed?.setAttribute(TOUR_PULSE_ATTRIBUTE, '');
        return () => {
            document.removeEventListener('click', onClick, true);
            window.clearTimeout(timer);
            pulsed?.removeAttribute(TOUR_PULSE_ATTRIBUTE);
        };
    }, [advanceFrom, currentAdvanceOn, currentTarget, listening, readyIndex]);

    if (!active) {
        return null;
    }

    return (
        <Joyride
            steps={joyrideSteps}
            run={runState.run && !paused}
            stepIndex={readyIndex}
            continuous
            onEvent={handleCallback}
            tooltipComponent={tooltipComponent}
            locale={{
                back: translate('productTour.back'),
                next: translate('productTour.next'),
                last: translate('productTour.done'),
                close: translate('productTour.done'),
                skip: translate('productTour.done'),
            }}
            options={{
                skipBeacon: true,
                closeButtonAction: 'skip',
                // The app shell is a fixed-viewport layout; scrolling the
                // window would break it and every tour target is in view.
                skipScroll: true,
                // Above the sticky page header (900) and the phone nav bar
                // (950), below dialogs (antd 1000), so a step's example
                // dialog opens on top of the tour.
                zIndex: 960,
            }}
        />
    );
};
