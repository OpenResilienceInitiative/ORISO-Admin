import { describe, expect, it } from 'vite-plus/test';
import type { Question } from '../ConversationModules/conversationModule';
import {
    addStep,
    duplicateJourney,
    prepareJourneyForPublish,
    setTopicPreselected,
    standardJourney,
    updateStep,
    type Journey,
    type JourneyStep,
    type StepCondition,
} from './journey';
import { editJourney, editJourneys, journeyProblems, type JourneyCommand } from './journeyEditing';
import {
    conditionSources,
    isRuleOutdated,
    matchingSources,
    toMatchingCriteria,
    withoutStaleConditions,
} from './stepConditions';

const reason = (): Question => ({
    id: 'reason',
    type: 'single',
    required: true,
    label: { de: 'Für wen schreiben Sie?' },
    options: [
        { id: 'self', label: { de: 'Für mich' } },
        { id: 'relative', label: { de: 'Als Angehörige/r' } },
    ],
    version: 2,
});

/** Mailberatung with a reason question as step 1 and a relatives step after it, before the core steps. */
const checkIn = (patch: Partial<Journey> = {}): Journey => {
    let journey = standardJourney('AGENCY_COUNSELLING', 'j1', 1);
    journey = addStep(journey, 'departure', { kind: 'question' }, 'who', 'j1:topic');
    journey = updateStep(journey, 'departure', 'who', { questions: [reason()] });
    journey = addStep(journey, 'departure', { kind: 'question' }, 'relatives', 'who');
    return { ...journey, ...patch };
};

const onlyRelatives: StepCondition = {
    match: 'all',
    rules: [{ kind: 'answer', stepId: 'who', questionId: 'reason', optionIds: ['relative'] }],
};

const stepIn = (journey: Journey, id: string) => journey.phases.departure.find((step) => step.id === id) as JourneyStep;
const ids = (journey: Journey) => journey.phases.departure.map((step) => step.core ?? step.id);
const codes = (journey: Journey, all?: Journey[]) => journeyProblems(journey, all).map((problem) => problem.code);
const replace = (journey: Journey, id: string, patch: Partial<JourneyStep>): JourneyCommand => ({
    type: 'replaceStep',
    phase: 'departure',
    step: { ...stepIn(journey, id), ...patch },
});

describe('rule 1: a check-in that asks the topic later is the only registration journey', () => {
    const topicLast = (journey: Journey): Journey =>
        editJourney(journey, { type: 'moveStep', phase: 'departure', stepId: 'j1:topic', toIndex: 3 }).value as Journey;

    it('lets the only registration journey ask the topic after other steps', () => {
        const journey = checkIn({ routes: { registration: [1, 2], links: [] } });
        const result = editJourney(
            journey,
            { type: 'moveStep', phase: 'departure', stepId: 'j1:topic', toIndex: 3 },
            {
                level: 'platform',
                blocked: [],
                journeys: [journey],
            },
        );
        expect(result.ok).toBe(true);
        expect(ids(result.ok ? result.value : journey).slice(0, 4)).toEqual(['who', 'relatives', 'postcode', 'topic']);
    });

    it('refuses it while another journey also has a registration route, and says why', () => {
        const journey = checkIn({ routes: { registration: [1], links: [] } });
        const other = { ...standardJourney('AGENCY_COUNSELLING', 'j2', 2), routes: { registration: [2], links: [] } };
        const result = editJourney(
            journey,
            { type: 'moveStep', phase: 'departure', stepId: 'j1:topic', toIndex: 2 },
            { level: 'platform', blocked: [], journeys: [journey, other] },
        );
        expect(result).toEqual({ ok: false, reason: 'againstTheRules', problem: 'topicLaterNotOnlyRegistration' });
    });

    it('refuses routing a topic to a second journey once one asks the topic later', () => {
        const first = topicLast(checkIn({ routes: { registration: [1], links: [] } }));
        const second = standardJourney('AGENCY_COUNSELLING', 'j2', 2);
        const result = editJourneys([first, second], { type: 'assignRegistration', journeyId: 'j2', topicId: 2 });
        expect(result.ok).toBe(false);
        expect(result.ok === false && result.problem).toBe('topicLaterNotOnlyRegistration');
    });

    it('leaves journeys reached by links alone free, and a preselected topic is not asked', () => {
        const linkOnly = topicLast(
            checkIn({ routes: { registration: [], links: [{ id: 'l', name: 'L', topicIds: [3, 4] }] } }),
        );
        const other = { ...standardJourney('AGENCY_COUNSELLING', 'j2', 2), routes: { registration: [2], links: [] } };
        expect(codes(linkOnly, [linkOnly, other])).not.toContain('topicLaterNotOnlyRegistration');
        const preselected = setTopicPreselected(
            topicLast(checkIn({ routes: { registration: [], links: [{ id: 'l', name: 'L', topicIds: [3] }] } })),
            true,
        );
        expect(codes(preselected, [preselected, other])).toEqual([]);
    });
});

describe('rule 2: conditions on check-in steps read earlier steps only', () => {
    it('accepts a condition on an earlier answer', () => {
        const journey = checkIn();
        const result = editJourney(journey, replace(journey, 'relatives', { when: onlyRelatives }));
        expect(result.ok).toBe(true);
    });

    it('accepts rules on the topic and on ticked topics asked before', () => {
        let journey = checkIn();
        journey = addStep(journey, 'departure', { kind: 'addon', addon: 'topics' }, 'ticked', 'who');
        const when: StepCondition = {
            match: 'any',
            rules: [
                { kind: 'topic', topicIds: [1] },
                { kind: 'topics', topicIds: [5] },
            ],
        };
        expect(editJourney(journey, replace(journey, 'relatives', { when })).ok).toBe(true);
        expect(editJourney(journey, replace(journey, 'who', { when })).ok).toBe(false);
    });

    it('refuses a condition on topic, centre, user name and consent, and in the flight', () => {
        const journey = checkIn();
        ['j1:topic', 'j1:agency', 'j1:username', 'j1:consent'].forEach((id) => {
            const result = editJourney(
                journey,
                replace(journey, id, { when: { match: 'all', rules: [{ kind: 'topic', topicIds: [1] }] } }),
            );
            expect(result.ok === false && result.problem).toBe('conditionNotAllowed');
        });
        const enquiry = journey.phases.flight[0];
        const onBoard = editJourney(journey, {
            type: 'replaceStep',
            phase: 'flight',
            step: { ...enquiry, when: onlyRelatives },
        });
        expect(onBoard.ok === false && onBoard.problem).toBe('conditionNotAllowed');
    });

    it('refuses a rule on a later step and an empty condition', () => {
        const journey = checkIn();
        const later = editJourney(journey, replace(journey, 'who', { when: { ...onlyRelatives } }));
        expect(later.ok === false && later.problem).toBe('conditionReadsLater');
        const empty = editJourney(journey, replace(journey, 'relatives', { when: { match: 'all', rules: [] } }));
        expect(empty.ok === false && empty.problem).toBe('conditionEmpty');
        const noValues = editJourney(
            journey,
            replace(journey, 'relatives', {
                when: { match: 'all', rules: [{ kind: 'answer', stepId: 'who', questionId: 'reason', optionIds: [] }] },
            }),
        );
        expect(noValues.ok === false && noValues.problem).toBe('conditionEmpty');
    });

    it('refuses moving a conditional step above the step it reads', () => {
        const journey = editJourney(checkIn(), replace(checkIn(), 'relatives', { when: onlyRelatives }))
            .value as Journey;
        const result = editJourney(journey, { type: 'moveStep', phase: 'departure', stepId: 'relatives', toIndex: 0 });
        expect(result).toEqual({ ok: false, reason: 'againstTheRules', problem: 'conditionReadsLater' });
    });

    it('offers only what earlier steps ask, choice questions only', () => {
        const journey = checkIn();
        expect(conditionSources(journey, 'j1:topic')).toEqual([]);
        expect(conditionSources(journey, 'relatives').map((source) => source.kind)).toEqual(['topic', 'answer']);
    });

    it('drops an option or a question that went away from the conditions that read it', () => {
        const journey = editJourney(checkIn(), replace(checkIn(), 'relatives', { when: onlyRelatives }))
            .value as Journey;
        const withoutOption = updateStep(journey, 'departure', 'who', {
            questions: [{ ...reason(), options: reason().options.slice(0, 1) }],
        });
        expect(stepIn(withoutStaleConditions(withoutOption), 'relatives').when).toBeUndefined();
        const removed = editJourney(journey, { type: 'removeStep', phase: 'departure', stepId: 'who' });
        expect(removed.ok).toBe(true);
        expect(removed.ok && stepIn(removed.value, 'relatives').when).toBeUndefined();
    });

    it('keeps a copied journey reading its own steps', () => {
        const journey = editJourney(checkIn(), replace(checkIn(), 'relatives', { when: onlyRelatives }))
            .value as Journey;
        const copy = duplicateJourney([journey], 'j1', 'c') as Journey;
        expect(codes(copy)).toEqual([]);
        const rule = copy.phases.departure.find((step) => step.when)?.when?.rules[0];
        expect(rule && rule.kind === 'answer' && rule.stepId).not.toBe('who');
    });
});

describe('rule 3: free text never goes into the statistics', () => {
    it('refuses the statistics use on a free-text question', () => {
        const journey = checkIn();
        const text: Question = {
            ...reason(),
            id: 'free',
            type: 'text',
            options: [],
            use: { counsellor: true, statistics: true },
        };
        const result = editJourney(journey, replace(journey, 'who', { questions: [reason(), text] }));
        expect(result.ok === false && result.problem).toBe('statisticsOnFreeText');
        const choice = { ...reason(), use: { counsellor: false, statistics: true } };
        expect(editJourney(journey, replace(journey, 'who', { questions: [choice] })).ok).toBe(true);
    });
});

describe('rule 4: the centre is chosen before consent', () => {
    const agencyAfterConsent = (journey: Journey) =>
        editJourney(journey, { type: 'moveStep', phase: 'departure', stepId: 'j1:agency', toIndex: 6 });

    it('refuses the centre after consent in a registration journey', () => {
        const result = agencyAfterConsent(checkIn({ routes: { registration: [1], links: [] } }));
        expect(result.ok === false && result.problem).toBe('agencyBeforeConsent');
    });

    it('refuses it for a link without a centre, and allows it when every link brings one', () => {
        const open = agencyAfterConsent(
            checkIn({ routes: { registration: [], links: [{ id: 'l', name: 'L', topicIds: [1] }] } }),
        );
        expect(open.ok).toBe(false);
        const fixed = agencyAfterConsent(
            checkIn({ routes: { registration: [], links: [{ id: 'l', name: 'L', topicIds: [1], agencyId: 12 }] } }),
        );
        expect(fixed.ok).toBe(true);
    });
});

describe('rule 5: the postcode no longer has to precede the centre', () => {
    it('lets the centre come first', () => {
        const journey = checkIn({ routes: { registration: [1], links: [] } });
        const result = editJourney(journey, {
            type: 'moveStep',
            phase: 'departure',
            stepId: 'j1:postcode',
            toIndex: 4,
        });
        expect(result.ok).toBe(true);
        expect(ids(result.ok ? result.value : journey).indexOf('agency')).toBeLessThan(
            ids(result.ok ? result.value : journey).indexOf('postcode'),
        );
    });
});

describe('rule 6: a new use changes the meaning of a question', () => {
    it('raises the version when the use changes, not when the default is written out', () => {
        const stored = checkIn();
        const withUse = (use: Question['use']) =>
            updateStep(stored, 'departure', 'who', { questions: [{ ...reason(), use }] });
        const question = (journey: Journey) => stepIn(journey, 'who').questions?.[0];
        expect(
            question(prepareJourneyForPublish(withUse({ counsellor: true, statistics: false }), stored))?.version,
        ).toBe(2);
        expect(
            question(prepareJourneyForPublish(withUse({ counsellor: false, statistics: true }), stored))?.version,
        ).toBe(3);
    });
});

describe('the matching criteria of a Beratungsstelle', () => {
    const registration = (): Journey => {
        const journey = addStep(
            checkIn({ routes: { registration: [1], links: [] } }),
            'departure',
            { kind: 'addon', addon: 'topics' },
            'ticked',
        );
        return journey;
    };

    it('read the choice questions and ticked topics of the registration journeys only', () => {
        const linkOnly = { ...standardJourney('AGENCY_COUNSELLING', 'j2', 2), id: 'j2' };
        const sources = matchingSources([registration(), linkOnly]);
        expect(sources.map((source) => (source.kind === 'answer' ? source.stepId : source.kind))).toEqual([
            'who',
            'relatives',
            'topics',
        ]);
    });

    it('remember the question version and flag a rule as outdated when it changes or its option goes', () => {
        const sources = matchingSources([registration()]);
        const criteria = toMatchingCriteria(
            { match: 'all', rules: [{ kind: 'answer', stepId: 'who', questionId: 'reason', optionIds: ['relative'] }] },
            sources,
        );
        expect(criteria.rules[0]).toMatchObject({ questionVersion: 2 });
        expect(isRuleOutdated(criteria.rules[0], sources)).toBe(false);
        const newer = matchingSources([
            updateStep(registration(), 'departure', 'who', { questions: [{ ...reason(), version: 3 }] }),
        ]);
        expect(isRuleOutdated(criteria.rules[0], newer)).toBe(true);
        expect(toMatchingCriteria(criteria, newer).rules[0]).toMatchObject({ questionVersion: 2 });
        const withoutOption = matchingSources([
            updateStep(registration(), 'departure', 'who', {
                questions: [{ ...reason(), options: reason().options.slice(0, 1) }],
            }),
        ]);
        expect(isRuleOutdated(criteria.rules[0], withoutOption)).toBe(true);
        expect(isRuleOutdated(criteria.rules[0], [])).toBe(true);
    });
});
