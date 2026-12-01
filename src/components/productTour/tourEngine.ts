import { ACTIONS, EVENTS, STATUS } from 'react-joyride';
import type { Step } from 'react-joyride';
import type { TourEvent, TourStatus, TourStep } from './types';

/**
 * `[data-tour-target="<name>"]`. A space scopes a target to an anchor around
 * it: `legal-imprint legal-save` is the save button inside the imprint tile,
 * not the first save button on the page.
 */
export const tourTargetSelector = (target: string) =>
    target
        .split(' ')
        .filter(Boolean)
        .map((name) => `[data-tour-target="${name}"]`)
        .join(' ');

export const mapStepsToJoyride = (steps: TourStep[]): Step[] =>
    steps.map((step) => ({
        id: step.id,
        target: step.target ? tourTargetSelector(step.target) : 'body',
        placement: step.placement ?? (step.target ? 'bottom' : 'center'),
        title: step.titleKey,
        content: step.contentKey,
        // Watch steps keep the highlighted control inert, so a tour never
        // saves, sends or deletes by accident; an action step must let the
        // admin reach and click it. The example dialog sits outside the
        // tooltip, so a step with one must not trap focus either.
        blockTargetInteraction: !step.advanceOn,
        // Floating UI only shifts along the main axis by default: a tooltip
        // under a target near the bottom edge ran off-screen and took "Weiter"
        // with it. Shifting on the cross axis too keeps the whole card visible.
        floatingOptions: { shiftOptions: { crossAxis: true, padding: 12 } },
        ...((step.advanceOn || step.preview) && { disableFocusTrap: true }),
        // Read by the tooltip: no Next on a self-advancing step, no Back after
        // a click that navigated, and the optional example button.
        ...((step.advanceOn || step.hideBack || step.preview) && {
            data: {
                ...(step.advanceOn && { advanceOn: step.advanceOn }),
                ...(step.hideBack && { hideBack: true }),
                ...(step.preview && { preview: step.preview }),
            },
        }),
    }));

/**
 * A side placement is meaningless when the target effectively fills the
 * viewport (e.g. the session list column on mobile) — the tooltip would be
 * positioned off-screen. Fall back to a centered overlay in that case.
 */
/** Above this share of the viewport a target leaves no room for a side tooltip. */
export const SIDE_ROOM_COVERAGE = 0.6;

export const effectivePlacement = (
    placement: TourStep['placement'],
    targetRect: { width: number; height: number } | null,
    viewport: { width: number; height: number },
): TourStep['placement'] => {
    if (!targetRect || placement === 'center') {
        return placement;
    }
    const widthCoverage = Math.min(targetRect.width, viewport.width) / viewport.width;
    const heightCoverage = Math.min(targetRect.height, viewport.height) / viewport.height;
    // A side placement needs horizontal room, top/bottom need vertical room;
    // 'auto' can use whichever axis still has space.
    let coverage;
    if (placement === 'left' || placement === 'right') {
        coverage = widthCoverage;
    } else if (placement === 'top' || placement === 'bottom') {
        coverage = heightCoverage;
    } else {
        coverage = Math.min(widthCoverage, heightCoverage);
    }
    // A tooltip beside a target needs room on that side; a tall form or a
    // wide panel leaves none, so the tooltip is centered over the highlight.
    return coverage >= SIDE_ROOM_COVERAGE ? 'center' : placement;
};

export interface TourRunState {
    status: TourStatus;
    stepIndex: number;
    run: boolean;
}

export const initialTourRunState: TourRunState = {
    status: 'not_started',
    stepIndex: 0,
    run: false,
};

/** The subset of Joyride's CallBackProps the reducer consumes. */
export interface TourCallbackInput {
    action: string;
    index: number;
    status: string;
    type: string;
}

export interface TourReduction {
    state: TourRunState;
    events: TourEvent[];
}

/**
 * Pure transition function from a Joyride callback to the next controlled
 * run-state plus the domain events it implies. Closing or skipping is never
 * reported as completion; a missing final target closes the tour without a
 * terminal status so it stays resumable.
 */
export const reduceTourCallback = (state: TourRunState, cb: TourCallbackInput, stepCount: number): TourReduction => {
    const events: TourEvent[] = [];
    const next = { ...state };
    const isLastStep = cb.index >= stepCount - 1;

    if (cb.type === EVENTS.TOUR_START) {
        next.status = 'in_progress';
        next.run = true;
        events.push('tour_started');
        return { state: next, events };
    }

    if (cb.type === EVENTS.TOOLTIP) {
        events.push('step_viewed');
        return { state: next, events };
    }

    if (cb.type === EVENTS.TARGET_NOT_FOUND) {
        events.push('target_missing');
        const direction = cb.action === ACTIONS.PREV ? -1 : 1;
        const nextIndex = cb.index + direction;
        if (nextIndex < 0 || nextIndex >= stepCount) {
            // No presentable step in that direction: close without a terminal
            // status so the tour stays resumable.
            next.run = false;
        } else {
            next.stepIndex = nextIndex;
        }
        return { state: next, events };
    }

    if (cb.type === EVENTS.STEP_AFTER) {
        if (cb.action === ACTIONS.CLOSE) {
            next.run = false;
            next.status = 'skipped';
            events.push('tour_skipped');
            return { state: next, events };
        }
        if (cb.action === ACTIONS.PREV) {
            next.stepIndex = Math.max(0, cb.index - 1);
            return { state: next, events };
        }
        if (cb.action === ACTIONS.NEXT) {
            events.push('step_completed');
            if (isLastStep) {
                next.run = false;
                next.status = 'completed';
                events.push('tour_completed');
            } else {
                next.stepIndex = cb.index + 1;
            }
            return { state: next, events };
        }
    }

    if (cb.type === EVENTS.TOUR_END) {
        if (cb.status === STATUS.SKIPPED && state.status !== 'completed') {
            next.run = false;
            next.status = 'skipped';
            events.push('tour_skipped');
        } else if (cb.status === STATUS.FINISHED && state.status !== 'completed') {
            next.run = false;
            next.status = 'completed';
            events.push('tour_completed');
        }
        return { state: next, events };
    }

    return { state: next, events };
};

/**
 * How long to wait for a step's target. An optional step on a page that is
 * already there (no navigation for this step) gets a short wait: its target
 * either rendered already or does not exist for this role or viewport, and a
 * phone admin should not sit through several full timeouts in a row.
 */
export const OPTIONAL_SETTLED_TIMEOUT_MS = 600;

export const targetWaitMs = (step: Pick<TourStep, 'optional'>, navigated: boolean, baseMs: number): number =>
    step.optional && !navigated ? Math.min(baseMs, OPTIONAL_SETTLED_TIMEOUT_MS) : baseMs;
