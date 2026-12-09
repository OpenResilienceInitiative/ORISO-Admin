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

export const estimateMinutes = (tour: TourDefinition) =>
    Math.max(1, Math.ceil((tour.steps.length * SECONDS_PER_STEP) / 60));

export const describeTour = (tour: TourDefinition, status: TourStatus, resumeStepId?: string): TourFacts => {
    const resumeIndex = resumeStepId ? tour.steps.findIndex(({ id }) => id === resumeStepId) : -1;
    const doneSteps = status === 'completed' ? tour.steps.length : Math.max(resumeIndex, 0);
    return {
        minutes: estimateMinutes(tour),
        totalSteps: tour.steps.length,
        doneSteps,
        nextStepTitleKey: status === 'completed' ? undefined : tour.steps[doneSteps]?.titleKey,
    };
};

/** Pick up an interrupted tour first; otherwise the first unfinished tour in learning order. */
export const recommendTour = <T extends Entry>(entries: T[]): T | undefined =>
    entries.find(({ status }) => status === 'in_progress') ?? entries.find(({ status }) => status !== 'completed');

/** The card a theme column opens with: the recommendation if it is here, else the first unfinished tour. */
export const pickActiveTour = <T extends Entry>(column: T[], recommended: T | undefined): string | undefined =>
    (column.find((entry) => entry === recommended) ?? recommendTour(column) ?? column[0])?.tour.id;
