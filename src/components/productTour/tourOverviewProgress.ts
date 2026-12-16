import type { TutorialProgressItem } from '../../api/tutorial/getTutorialProgress';
import type { TourDefinition, TourStatus } from './types';

export type TourStartMode = 'start' | 'continue' | 'restart';
export type LaunchOverviewTour = (tour: TourDefinition, mode: TourStartMode, currentStepId?: string) => void;
export type TourOverviewProgress = Pick<TutorialProgressItem, 'tourId' | 'tourVersion' | 'status' | 'currentStepId'>;

export const actionForTourStatus = (status: TourStatus): TourStartMode => {
    if (status === 'in_progress') return 'continue';
    if (status === 'completed' || status === 'skipped') return 'restart';
    return 'start';
};
