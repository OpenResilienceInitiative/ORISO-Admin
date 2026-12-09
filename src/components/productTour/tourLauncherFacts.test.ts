import { describe, expect, it } from 'vite-plus/test';
import { describeTour, estimateMinutes, pickActiveTour, recommendTour } from './tourLauncherFacts';
import type { TourDefinition, TourStatus } from './types';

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
        titleKey: `${id}.step-${index + 1}`,
        contentKey: 'Step',
    })),
});

const entry = (id: string, status: TourStatus, steps = 3) => ({ tour: tour(id, steps), status });

describe('describeTour', () => {
    it('names the saved checkpoint as the next step and counts the steps before it as done', () => {
        expect(describeTour(tour('invite', 6), 'in_progress', 'step-4')).toEqual({
            minutes: 3,
            totalSteps: 6,
            doneSteps: 3,
            nextStepTitleKey: 'invite.step-4',
        });
    });

    it('starts a fresh tour with its first step and marks a finished one as fully done', () => {
        expect(describeTour(tour('invite', 2), 'not_started')).toMatchObject({
            doneSteps: 0,
            nextStepTitleKey: 'invite.step-1',
        });
        expect(describeTour(tour('invite', 2), 'completed')).toMatchObject({
            doneSteps: 2,
            nextStepTitleKey: undefined,
        });
    });

    it('treats an unknown checkpoint as a start from the beginning', () => {
        expect(describeTour(tour('invite', 4), 'in_progress', 'removed')).toMatchObject({
            doneSteps: 0,
            nextStepTitleKey: 'invite.step-1',
        });
    });
});

describe('describeTour with click steps', () => {
    const clicky: TourDefinition = {
        ...tour('legal', 4),
        steps: tour('legal', 4).steps.map((step, index) =>
            index === 1 ? { ...step, advanceOn: { type: 'click' as const } } : step,
        ),
    };

    it('leaves the click step out of the count', () => {
        expect(describeTour(clicky, 'not_started')).toMatchObject({ totalSteps: 3, doneSteps: 0 });
    });

    it('names the step the tour really resumes at, even a click step', () => {
        expect(describeTour(clicky, 'in_progress', 'step-2')).toMatchObject({
            doneSteps: 1,
            nextStepTitleKey: 'legal.step-2',
        });
    });
});

describe('estimateMinutes', () => {
    it('rounds up to whole minutes and never says zero', () => {
        expect(estimateMinutes(tour('short', 1))).toBe(1);
        expect(estimateMinutes(tour('long', 19))).toBe(8);
    });
});

describe('recommendTour', () => {
    it('picks up an interrupted tour before any fresh one', () => {
        const entries = [entry('a', 'not_started'), entry('b', 'completed'), entry('c', 'in_progress')];
        expect(recommendTour(entries)?.tour.id).toBe('c');
    });

    it('otherwise takes the first unfinished tour in learning order', () => {
        expect(
            recommendTour([entry('a', 'completed'), entry('b', 'skipped'), entry('c', 'not_started')])?.tour.id,
        ).toBe('b');
        expect(recommendTour([entry('a', 'completed')])).toBeUndefined();
    });
});

describe('pickActiveTour', () => {
    it('opens the recommended tour in its column, else an interrupted or unfinished one, else the first', () => {
        const column = [entry('a', 'completed'), entry('b', 'not_started'), entry('c', 'in_progress')];
        expect(pickActiveTour(column, column[2])).toBe('c');
        expect(pickActiveTour(column, undefined)).toBe('c');
        expect(pickActiveTour([entry('a', 'completed'), entry('b', 'not_started')], undefined)).toBe('b');
        expect(pickActiveTour([entry('a', 'completed')], undefined)).toBe('a');
    });
});
