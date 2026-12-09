import { describe, expect, it } from 'vite-plus/test';
import type { TutorialProgressItem } from '../../api/tutorial/getTutorialProgress';
import { groupAdminTours, summarizeTourProgress } from './tourLauncherGroups';
import type { TourDefinition } from './types';

const tour = (id: string, stepCount: number): TourDefinition => ({
    id,
    version: 1,
    surface: 'admin',
    audiences: ['tenant_admin'],
    titleKey: `${id}.title`,
    summaryKey: `${id}.summary`,
    steps: Array.from({ length: stepCount }, (_, index) => ({
        id: `step-${index + 1}`,
        target: '',
        titleKey: 'Step',
        contentKey: 'Step',
    })),
});

const saved = (tourId: string, status: TutorialProgressItem['status'], currentStepId?: string) =>
    ({ surface: 'admin', tourId, tourVersion: 1, status, currentStepId } as TutorialProgressItem);

describe('summarizeTourProgress', () => {
    const tours = [
        tour('admin-introduction', 4),
        tour('tenant-admins-add', 3),
        tour('counsellor-accounts', 5),
        tour('tenant-legal-texts', 2),
        tour('agency-go-live', 6),
    ];

    it('counts every tour of every theme, not only the one under the pointer', () => {
        const groups = groupAdminTours(tours, [saved('tenant-legal-texts', 'completed')]);

        expect(groups.length).toBeGreaterThan(1);
        expect(summarizeTourProgress(groups)).toEqual({
            completedTours: 1,
            totalTours: 5,
            completedSteps: 2,
            totalSteps: 20,
        });
    });

    it('counts the steps before the saved checkpoint of a tour in progress', () => {
        const groups = groupAdminTours(tours, [
            saved('counsellor-accounts', 'in_progress', 'step-3'),
            saved('agency-go-live', 'skipped'),
        ]);

        expect(summarizeTourProgress(groups)).toMatchObject({ completedTours: 0, completedSteps: 2 });
    });
});
