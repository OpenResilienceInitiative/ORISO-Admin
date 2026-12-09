import type { TourDefinition, TourStatus } from './types';

/** Rough reading pace of one step; only feeds the "ca. N Min." estimate. */
const SECONDS_PER_STEP = 25;

export interface TourFacts {
    minutes: number;
    totalSteps: number;
    doneSteps: number;
    /** The step the admin sees next: the saved checkpoint, or the first step. Unset once completed. */
    nextStepTitleKey?: string;
}

interface Entry {
    tour: TourDefinition;
    status: TourStatus;
}

/**
 * The steps that teach something. A step the admin finishes with their own click only opens a page or a
 * tab ("Klicken Sie auf …"); it still guides the tour but is not a step worth counting or naming.
 */
const teachingSteps = (tour: TourDefinition) => tour.steps.filter((step) => !step.advanceOn);

export const estimateMinutes = (tour: TourDefinition) =>
    Math.max(1, Math.ceil((teachingSteps(tour).length * SECONDS_PER_STEP) / 60));

export const describeTour = (tour: TourDefinition, status: TourStatus, resumeStepId?: string): TourFacts => {
    const counted = teachingSteps(tour);
    const resumeIndex = resumeStepId ? tour.steps.findIndex(({ id }) => id === resumeStepId) : -1;
    const passed = new Set(tour.steps.slice(0, Math.max(resumeIndex, 0)));
    const doneSteps = status === 'completed' ? counted.length : counted.filter((step) => passed.has(step)).length;
    // Continue reopens the saved step itself, click step or not, so that is the one to name.
    const next = resumeIndex >= 0 ? tour.steps[resumeIndex] : counted[0];
    return {
        minutes: estimateMinutes(tour),
        totalSteps: counted.length,
        doneSteps,
        nextStepTitleKey: status === 'completed' ? undefined : next?.titleKey,
    };
};

/** Pick up an interrupted tour first; otherwise the first unfinished tour in learning order. */
export const recommendTour = <T extends Entry>(entries: T[]): T | undefined =>
    entries.find(({ status }) => status === 'in_progress') ?? entries.find(({ status }) => status !== 'completed');

/** The card a theme column opens with: the recommendation if it is here, else the first unfinished tour. */
export const pickActiveTour = <T extends Entry>(column: T[], recommended: T | undefined): string | undefined =>
    (column.find((entry) => entry === recommended) ?? recommendTour(column) ?? column[0])?.tour.id;
