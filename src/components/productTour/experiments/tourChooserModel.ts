import type { TourDefinition, TourStatus } from '../types';

/** Rough reading pace of one tour step, used only for the "ca. N Min." estimate. */
const SECONDS_PER_STEP = 25;

export type StepState = 'done' | 'next' | 'open';

export interface TourFacts {
    minutes: number;
    totalSteps: number;
    doneSteps: number;
    /** The step the admin sees next: the saved checkpoint, or the first step. */
    nextStepTitleKey?: string;
    steps: { id: string; titleKey: string; state: StepState }[];
}

export const estimateMinutes = (tour: TourDefinition) =>
    Math.max(1, Math.ceil((tour.steps.length * SECONDS_PER_STEP) / 60));

export const describeTour = (tour: TourDefinition, status: TourStatus, resumeStepId?: string): TourFacts => {
    const resumeIndex = resumeStepId ? tour.steps.findIndex(({ id }) => id === resumeStepId) : -1;
    const doneSteps = status === 'completed' ? tour.steps.length : Math.max(resumeIndex, 0);
    const nextIndex = status === 'completed' ? -1 : doneSteps;
    return {
        minutes: estimateMinutes(tour),
        totalSteps: tour.steps.length,
        doneSteps,
        nextStepTitleKey: tour.steps[nextIndex]?.titleKey,
        steps: tour.steps.map(({ id, titleKey }, index) => ({
            id,
            titleKey,
            state: index < doneSteps ? 'done' : index === nextIndex ? 'next' : 'open',
        })),
    };
};

/** Pick up an interrupted tour first; otherwise the first unfinished tour in learning order. */
export const recommendTour = <T extends { tour: TourDefinition; status: TourStatus }>(entries: T[]) =>
    entries.find(({ status }) => status === 'in_progress') ?? entries.find(({ status }) => status !== 'completed');
