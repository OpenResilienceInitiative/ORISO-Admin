import type { TutorialProgressItem } from '../../api/tutorial/getTutorialProgress';
import type { TourDefinition, TourStatus } from './types';

const themes = [
    { id: 'orientation', tourIds: ['admin-introduction', 'responsibility-cascade'] },
    { id: 'accounts', tourIds: ['tenant-admins-add', 'counsellor-accounts', 'accounts-edit-delete'] },
    { id: 'legal', tourIds: ['tenant-legal-texts', 'agency-legal-texts', 'contract-signature'] },
    { id: 'settings', tourIds: ['tenant-appearance', 'feature-access', 'registration-journeys'] },
    { id: 'agencies', tourIds: ['agency-go-live'] },
] as const;

export type TourThemeId = (typeof themes)[number]['id'];

interface TourTheme {
    id: TourThemeId;
    titleKey: `productTour.launcher.theme.${TourThemeId}`;
    completed: number;
    tours: { tour: TourDefinition; status: TourStatus; resumeStepId?: string }[];
}

const themeByTour = new Map<string, TourThemeId>(
    themes.flatMap(({ id, tourIds }) => tourIds.map((tourId) => [tourId, id] as const)),
);

/** Group only the tours already authorized for this audience. */
export const groupAdminTours = (tours: TourDefinition[], progress: TutorialProgressItem[]): TourTheme[] => {
    const byVersion = new Map(progress.map((entry) => [`${entry.tourId}:${entry.tourVersion}`, entry]));

    return themes.flatMap(({ id }): TourTheme[] => {
        const entries = tours.flatMap((tour) => {
            if ((themeByTour.get(tour.id) ?? 'orientation') !== id) return [];
            const saved = byVersion.get(`${tour.id}:${tour.version}`);
            const status = saved?.status ?? 'not_started';
            const resumeStepId =
                status === 'in_progress' && tour.steps.some(({ id: stepId }) => stepId === saved?.currentStepId)
                    ? saved?.currentStepId ?? undefined
                    : undefined;
            return [{ tour, status, resumeStepId }];
        });

        if (!entries.length) return [];
        return [
            {
                id,
                titleKey: `productTour.launcher.theme.${id}`,
                completed: entries.filter(({ status }) => status === 'completed').length,
                tours: entries,
            },
        ];
    });
};

export interface TourProgressSummary {
    completedTours: number;
    totalTours: number;
    completedSteps: number;
    totalSteps: number;
}

/** Whole-catalogue progress: every tour of every theme, never only one theme. */
export const summarizeTourProgress = (groups: TourTheme[]): TourProgressSummary =>
    groups
        .flatMap(({ tours }) => tours)
        .reduce(
            (summary, { tour, status, resumeStepId }) => {
                const resumeIndex = resumeStepId ? tour.steps.findIndex(({ id }) => id === resumeStepId) : 0;
                const doneSteps = status === 'completed' ? tour.steps.length : Math.max(resumeIndex, 0);
                return {
                    completedTours: summary.completedTours + (status === 'completed' ? 1 : 0),
                    totalTours: summary.totalTours + 1,
                    completedSteps: summary.completedSteps + doneSteps,
                    totalSteps: summary.totalSteps + tour.steps.length,
                };
            },
            { completedTours: 0, totalTours: 0, completedSteps: 0, totalSteps: 0 },
        );
