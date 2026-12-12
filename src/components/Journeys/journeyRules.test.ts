import { describe, expect, it } from 'vite-plus/test';
import type { Question } from '../ConversationModules/conversationModule';
import {
    DEFAULT_HANDOVER,
    addStep,
    duplicateJourney,
    setHandover,
    exampleSurveySteps,
    prepareJourneyForPublish,
    setTopicPreselected,
    shippedJourneys,
    standardJourney,
    START_OF_PHASE,
    updateStep,
    type Journey,
    type JourneyHandover,
    type JourneyPhase,
    type JourneyStep,
    type StepCondition,
} from './journey';
import { editJourney, installationProblems, journeyProblems, type JourneyCommand } from './journeyEditing';
import {
    OTHER_OPTION_ID,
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
const codes = (journey: Journey) => journeyProblems(journey).map((problem) => problem.code);
const replace = (journey: Journey, id: string, patch: Partial<JourneyStep>): JourneyCommand => ({
    type: 'replaceStep',
    phase: 'departure',
    step: { ...stepIn(journey, id), ...patch },
});

describe('T1: "Thema wählen" is the first check-in step', () => {
    it('refuses a step before the topic, naming the topic', () => {
        const journey = checkIn();
        const who = stepIn(journey, 'who');
        const early = {
            ...journey,
            phases: {
                ...journey.phases,
                departure: [who, ...journey.phases.departure.filter((step) => step !== who)],
            },
        };
        expect(journeyProblems(early)).toContainEqual({ code: 'topicNotFirst', journeyId: 'j1', stepId: 'j1:topic' });
        expect(codes(journey)).not.toContain('topicNotFirst');
        const preselected = setTopicPreselected(
            { ...early, routes: { registration: [], links: [{ id: 'l', name: 'L', topicIds: [3] }] } },
            true,
        );
        expect(codes(preselected)).toContain('topicNotFirst');
    });

    it('accepts a check-in without the topic step', () => {
        const journey = checkIn();
        const withoutTopic = {
            ...journey,
            phases: { ...journey.phases, departure: journey.phases.departure.filter((step) => step.core !== 'topic') },
        };
        expect(codes(withoutTopic)).not.toContain('topicNotFirst');
    });

    it('moves neither the topic nor a step above it', () => {
        const journey = checkIn();
        const topic = editJourney(journey, { type: 'moveStep', phase: 'departure', stepId: 'j1:topic', toIndex: 3 });
        expect(topic.ok).toBe(false);
        const above = editJourney(journey, { type: 'moveStep', phase: 'departure', stepId: 'who', toIndex: 0 });
        expect(above.ok).toBe(false);
    });

    it('puts a step added at the start right below the topic', () => {
        const result = editJourney(checkIn(), {
            type: 'addStep',
            phase: 'departure',
            step: { kind: 'question' },
            id: 'early',
            after: START_OF_PHASE,
        });
        expect(result.ok && ids(result.value).slice(0, 3)).toEqual(['topic', 'early', 'who']);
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
    /** Only a stored journey can hold this: no move puts a step below the account page (A1). */
    const agencyAfterConsent = (patch: Partial<Journey>): Journey => {
        const journey = checkIn(patch);
        const agency = stepIn(journey, 'j1:agency');
        const rest = journey.phases.departure.filter((step) => step !== agency);
        return { ...journey, phases: { ...journey.phases, departure: [...rest, agency] } };
    };
    const breaksRule4 = (journey: Journey) =>
        journeyProblems(journey).some((problem) => problem.code === 'agencyBeforeConsent');

    it('refuses the centre after consent in a registration journey', () => {
        expect(breaksRule4(agencyAfterConsent({ routes: { registration: [1], links: [] } }))).toBe(true);
    });

    it('refuses it for a link without a centre, and allows it when every link brings one', () => {
        expect(
            breaksRule4(
                agencyAfterConsent({ routes: { registration: [], links: [{ id: 'l', name: 'L', topicIds: [1] }] } }),
            ),
        ).toBe(true);
        expect(
            breaksRule4(
                agencyAfterConsent({
                    routes: { registration: [], links: [{ id: 'l', name: 'L', topicIds: [1], agencyId: 12 }] },
                }),
            ),
        ).toBe(false);
    });

    it('cannot be broken by a move: the centre stays above the account page', () => {
        const journey = checkIn({ routes: { registration: [1], links: [] } });
        const result = editJourney(journey, { type: 'moveStep', phase: 'departure', stepId: 'j1:agency', toIndex: 6 });
        expect(result.ok).toBe(false);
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

describe('the save rules of UserService', () => {
    const withWhen = (when: StepCondition, journey = checkIn()) =>
        updateStep(journey, 'departure', 'relatives', { when });
    const answerRule = (patch: Partial<{ questionId: string; optionIds: string[] }> = {}): StepCondition => ({
        match: 'all',
        rules: [{ kind: 'answer', stepId: 'who', questionId: 'reason', optionIds: ['relative'], ...patch }],
    });
    const withQuestions = (questions: Question[], journey = checkIn()) =>
        updateStep(journey, 'departure', 'who', { questions });

    it('accepts the shipped journeys and a duplicate of each', () => {
        const shipped = shippedJourneys([{ id: 1, name: 'Sucht' }]);
        expect(installationProblems(shipped, shipped)).toEqual([]);
        expect(codes(checkIn())).toEqual([]);
    });

    describe('S1: an answer rule reads an earlier choice question and its options', () => {
        it('refuses a rule on a free-text question or a note', () => {
            const text: Question = { ...reason(), type: 'text', options: [] };
            expect(codes(withWhen(answerRule(), withQuestions([text])))).toEqual(['conditionNotChoice']);
            const hint: Question = { ...reason(), type: 'hint', options: [] };
            expect(codes(withWhen(answerRule(), withQuestions([hint])))).toEqual(['conditionNotChoice']);
        });

        it('accepts single choice, dropdown and multiple choice', () => {
            const dropdown: Question = { ...reason(), display: 'dropdown' };
            const multi: Question = { ...reason(), type: 'multi', display: undefined };
            expect(codes(withWhen(answerRule(), withQuestions([dropdown])))).toEqual([]);
            expect(codes(withWhen(answerRule(), withQuestions([multi])))).toEqual([]);
        });

        it('refuses an option the question does not have, and "Etwas anderes" unless offered', () => {
            expect(codes(withWhen(answerRule({ optionIds: ['nope'] })))).toEqual(['conditionUnknownOption']);
            const other = answerRule({ optionIds: [OTHER_OPTION_ID] });
            expect(codes(withWhen(other))).toEqual(['conditionUnknownOption']);
            expect(codes(withWhen(other, withQuestions([{ ...reason(), other: true }])))).toEqual([]);
        });

        it('refuses a rule without options and one on a question asked later or not at all', () => {
            expect(codes(withWhen(answerRule({ optionIds: [] })))).toEqual(['conditionEmpty']);
            expect(codes(withWhen(answerRule({ questionId: 'gone' })))).toEqual(['conditionReadsLater']);
        });

        it('keeps "Etwas anderes" in a rule while the question offers it, and drops it when it goes', () => {
            const offered = withWhen(
                answerRule({ optionIds: ['relative', OTHER_OPTION_ID] }),
                withQuestions([{ ...reason(), other: true }]),
            );
            const rule = (journey: Journey) => stepIn(journey, 'relatives').when?.rules[0];
            expect(rule(withoutStaleConditions(offered))).toMatchObject({ optionIds: ['relative', OTHER_OPTION_ID] });
            const result = editJourney(offered, replace(offered, 'who', { questions: [reason()] }));
            expect(result.ok && rule(result.value)).toMatchObject({ optionIds: ['relative'] });
        });

        it('drops the rule when its question becomes free text, and the condition with its last rule', () => {
            const journey = withWhen(answerRule());
            const text: Question = { ...reason(), type: 'text', options: [] };
            const result = editJourney(journey, replace(journey, 'who', { questions: [text] }));
            expect(result.ok && stepIn(result.value, 'relatives').when).toBeUndefined();
        });

        it('offers "Etwas anderes" to the condition editor only where the question offers it', () => {
            const sources = (journey: Journey) => conditionSources(journey, 'relatives');
            expect(sources(checkIn())[1]).toMatchObject({ kind: 'answer', other: false });
            expect(sources(withQuestions([{ ...reason(), other: true }]))[1]).toMatchObject({ other: true });
        });
    });

    describe('S2: a topic rule names topics', () => {
        it('refuses no topics and topic ids that are not positive integers', () => {
            const topics = (topicIds: number[]): StepCondition => ({
                match: 'all',
                rules: [{ kind: 'topic', topicIds }],
            });
            expect(codes(withWhen(topics([1])))).toEqual([]);
            expect(codes(withWhen(topics([])))).toEqual(['conditionEmpty']);
            expect(codes(withWhen(topics([0])))).toEqual(['conditionInvalidTopic']);
            expect(codes(withWhen(topics([-2])))).toEqual(['conditionInvalidTopic']);
            expect(codes(withWhen(topics([1.5])))).toEqual(['conditionInvalidTopic']);
        });
    });

    describe('S3: option ids', () => {
        const withOptions = (...optionIds: string[]) =>
            withQuestions([{ ...reason(), options: optionIds.map((id) => ({ id, label: { de: id } })) }]);

        it('accepts safe ids and draft ids, which the server replaces', () => {
            expect(codes(withOptions('self', 'option-2_b', 'A'.repeat(64), 'new:option-k3-1'))).toEqual([]);
        });

        it('refuses commas, spaces, overlong ids, empty ids and the id of "Etwas anderes"', () => {
            ['a,b', 'a b', 'A'.repeat(65), '', OTHER_OPTION_ID, 'ä'].forEach((id) =>
                expect(codes(withOptions('self', id))).toEqual(['optionIdInvalid']),
            );
        });

        it('refuses the same id twice within a question, not across questions', () => {
            expect(codes(withOptions('self', 'self'))).toEqual(['optionIdDuplicate']);
            const second: Question = { ...reason(), id: 'second' };
            expect(codes(withQuestions([reason(), second]))).toEqual([]);
        });

        it('never makes an unsafe id for a new option', () => {
            const journey = editJourney(checkIn(), {
                type: 'addStep',
                phase: 'departure',
                step: { kind: 'question' },
                id: 'q',
                after: 'who',
            });
            expect(journey.ok && codes(journey.value)).toEqual([]);
        });
    });

    describe('S4: question ids are unique within the journey', () => {
        it('refuses the same question id in two steps, also across phases', () => {
            const twice = updateStep(checkIn(), 'departure', 'relatives', { questions: [reason()] });
            expect(codes(twice)).toEqual(['questionIdDuplicate']);
            const across = checkIn();
            const arrival = [
                { ...exampleSurveySteps('j1')[0], id: 'later', kind: 'question' as const, questions: [reason()] },
            ];
            expect(codes({ ...across, phases: { ...across.phases, arrival } })).toEqual(['questionIdDuplicate']);
        });

        it('refuses an edit that adds a duplicate', () => {
            const journey = checkIn();
            const result = editJourney(journey, replace(journey, 'relatives', { questions: [reason()] }));
            expect(result.ok === false && result.problem).toBe('questionIdDuplicate');
        });
    });

    describe('S5: a version never goes below the stored one', () => {
        it('refuses a lower version against the journey as loaded, not a higher or equal one', () => {
            const stored = checkIn();
            const lowered = withQuestions([{ ...reason(), version: 1 }]);
            expect(journeyProblems(lowered, stored).map((problem) => problem.code)).toEqual(['versionLowered']);
            expect(journeyProblems(stored, stored)).toEqual([]);
            const raised = withQuestions([{ ...reason(), version: 3 }]);
            expect(journeyProblems(raised, stored)).toEqual([]);
            expect(installationProblems([lowered], [stored]).map((problem) => problem.code)).toEqual([
                'versionLowered',
            ]);
        });

        it('compares the question of the same step only', () => {
            const stored = checkIn();
            const moved = updateStep(withQuestions([]), 'departure', 'relatives', {
                questions: [{ ...reason(), version: 1 }],
            });
            expect(journeyProblems(moved, stored)).toEqual([]);
        });
    });

    describe('S6: add-ons are known', () => {
        it('refuses an add-on the platform does not know', () => {
            const journey = checkIn();
            const unknown = {
                ...journey,
                phases: {
                    ...journey.phases,
                    departure: [
                        journey.phases.departure[0],
                        {
                            id: 'x',
                            kind: 'addon',
                            addon: 'shoeSize',
                            title: {},
                            description: {},
                        } as unknown as JourneyStep,
                        ...journey.phases.departure.slice(1),
                    ],
                },
            };
            expect(codes(unknown)).toEqual(['unknownAddon']);
            const known = addStep(journey, 'departure', { kind: 'addon', addon: 'language' }, 'lang', 'j1:topic');
            expect(codes(known)).toEqual([]);
        });
    });

    describe('S7: a Mailberatung check-in keeps topic, user name and consent', () => {
        const without = (core: string, journey = checkIn()): Journey => ({
            ...journey,
            phases: { ...journey.phases, departure: journey.phases.departure.filter((step) => step.core !== core) },
        });

        it.each(['topic', 'username', 'consent'])('refuses a check-in without %s', (core) => {
            expect(codes(without(core))).toContain('mustStepMissing');
        });

        it('does not ask it of an empty check-in or of another conversation type', () => {
            const journey = checkIn();
            expect(codes({ ...journey, phases: { ...journey.phases, departure: [] } })).toEqual([]);
            const live = standardJourney('LIVE_CHAT', 'l1', 2);
            expect(codes(without('consent', live))).not.toContain('mustStepMissing');
        });

        it('offers no way to remove them in the editor', () => {
            const journey = checkIn();
            ['j1:topic', 'j1:username', 'j1:consent'].forEach((stepId) =>
                expect(editJourney(journey, { type: 'removeStep', phase: 'departure', stepId }).ok).toBe(false),
            );
        });
    });

    describe('L1 to L3: a check-in step shares the screen of the step above only where both may', () => {
        const withFlag = (journey: Journey, stepId: string, withPrevious: unknown, phase: JourneyPhase = 'departure') =>
            updateStep(journey, phase, stepId, { withPrevious } as Partial<JourneyStep>);
        const problemsOf = (journey: Journey) =>
            journeyProblems(journey).map((problem) => `${problem.code}:${problem.stepId ?? ''}`);

        it('accepts linked questions, add-ons that ask something and the postcode, and false anywhere', () => {
            expect(ids(checkIn()).slice(0, 4)).toEqual(['topic', 'who', 'relatives', 'postcode']);
            expect(codes(withFlag(withFlag(checkIn(), 'relatives', true), 'j1:postcode', true))).toEqual([]);
            const age = addStep(checkIn(), 'departure', { kind: 'addon', addon: 'age' }, 'age', 'j1:postcode');
            expect(codes(withFlag(age, 'age', true))).toEqual([]);
            expect(codes(withFlag(checkIn(), 'j1:consent', false))).toEqual([]);
        });

        it('L1: refuses a value that is not a boolean', () => {
            expect(problemsOf(withFlag(checkIn(), 'relatives', 'yes'))).toEqual(['sameScreenNotAllowed:relatives']);
            expect(problemsOf(withFlag(checkIn(), 'relatives', null))).toEqual(['sameScreenNotAllowed:relatives']);
        });

        it('L2: refuses it on the first check-in step and outside the check-in', () => {
            const journey = checkIn();
            const withoutTopic = {
                ...journey,
                phases: {
                    ...journey.phases,
                    departure: journey.phases.departure.filter((step) => step.core !== 'topic'),
                },
            };
            expect(problemsOf(withFlag(withoutTopic, 'who', true))).toContain('sameScreenNotAllowed:who');
            const flightStep = journey.phases.flight[1].id;
            expect(problemsOf(withFlag(journey, flightStep, true, 'flight'))).toEqual([
                `sameScreenNotAllowed:${flightStep}`,
            ]);
        });

        it('L3: refuses it when the step or the step above may not share a screen', () => {
            expect(problemsOf(withFlag(checkIn(), 'who', true))).toEqual(['sameScreenNotAllowed:who']);
            expect(problemsOf(withFlag(checkIn(), 'j1:agency', true))).toEqual(['sameScreenNotAllowed:j1:agency']);
        });

        it('links and unlinks through the editor, and refuses a link the rules do not allow', () => {
            const command = (stepId: string, linked: boolean): JourneyCommand => ({
                type: 'setSameScreen',
                phase: 'departure',
                stepId,
                linked,
            });
            const linked = editJourney(checkIn(), command('relatives', true));
            expect(linked.ok && stepIn(linked.value, 'relatives').withPrevious).toBe(true);
            const unlinked = linked.ok ? editJourney(linked.value, command('relatives', false)) : linked;
            expect(unlinked.ok && stepIn(unlinked.value, 'relatives').withPrevious).toBeUndefined();
            expect(editJourney(checkIn(), command('who', true)).ok).toBe(false);
            const forced = editJourney(checkIn(), replace(checkIn(), 'who', { withPrevious: true }));
            expect(forced.ok === false && forced.problem).toBe('sameScreenNotAllowed');
        });

        it('never leaves a refused link behind after a move or a delete', () => {
            const linked = withFlag(checkIn(), 'relatives', true);
            const moved = editJourney(linked, {
                type: 'moveStep',
                phase: 'departure',
                stepId: 'j1:agency',
                toIndex: { targetId: 'relatives', side: 'before' },
            });
            expect(moved.ok && ids(moved.value).slice(0, 4)).toEqual(['topic', 'who', 'agency', 'relatives']);
            expect(moved.ok && codes(moved.value)).toEqual([]);
            const removed = editJourney(linked, { type: 'removeStep', phase: 'departure', stepId: 'who' });
            expect(removed.ok && codes(removed.value)).toEqual([]);
        });
    });
});

describe('A1: the account page ends the check-in', () => {
    it('refuses a step after user name, consent or e-mail, naming the step', () => {
        const journey = checkIn();
        const who = stepIn(journey, 'who');
        const late = {
            ...journey,
            phases: {
                ...journey.phases,
                departure: [...journey.phases.departure.filter((step) => step !== who), who],
            },
        };
        expect(journeyProblems(late)).toContainEqual({ code: 'accountNotLast', journeyId: 'j1', stepId: 'who' });
        expect(journeyProblems(journey).some((problem) => problem.code === 'accountNotLast')).toBe(false);
    });

    it('lets the account cores stand in any order among themselves', () => {
        const journey = checkIn();
        const result = editJourney(journey, { type: 'moveStep', phase: 'departure', stepId: 'j1:email', toIndex: 5 });
        expect(result.ok).toBe(true);
        expect(ids(result.ok ? result.value : journey).slice(-3)).toEqual(['email', 'username', 'consent']);
    });

    it('puts a step added at the end above the account page', () => {
        const result = editJourney(checkIn(), {
            type: 'addStep',
            phase: 'departure',
            step: { kind: 'question' },
            id: 'late',
        });
        expect(result.ok && ids(result.value).slice(-4)).toEqual(['late', 'username', 'consent', 'email']);
    });
});

/** The survey of the arrival with a condition on its comment question (not allowed there). */
const withSurveyQuestion = (journey: Journey): Journey => {
    const arrival = exampleSurveySteps('j1').map((step) =>
        step.id === 'j1:feedback'
            ? {
                  ...step,
                  questions: step.questions?.map((question) =>
                      question.id === 'comment'
                          ? {
                                ...question,
                                when: {
                                    match: 'all' as const,
                                    rules: [
                                        {
                                            kind: 'answer' as const,
                                            stepId: 'j1:feedback',
                                            questionId: 'whatHelped',
                                            optionIds: ['listening'],
                                        },
                                    ],
                                },
                            }
                          : question,
                  ),
              }
            : step,
    );
    return { ...journey, phases: { ...journey.phases, arrival } };
};

describe('Q1: conditions on questions', () => {
    const relative = (questionId: string, stepId = 'who'): StepCondition => ({
        match: 'all',
        rules: [{ kind: 'answer', stepId, questionId, optionIds: ['relative'] }],
    });
    const since = (when?: StepCondition): Question => ({
        id: 'since',
        type: 'text',
        required: true,
        label: { de: 'Seit wann?' },
        options: [],
        version: 1,
        ...(when ? { when } : {}),
    });
    /** The reason question of "who", with a second question in the same step. */
    const withSecond = (second: Question, first = reason()): Journey =>
        updateStep(checkIn(), 'departure', 'who', { questions: [first, second] });
    const questionCodes = (journey: Journey) =>
        journeyProblems(journey)
            .filter((problem) => problem.questionId)
            .map(({ code, stepId, questionId }) => ({ code, stepId, questionId }));

    it('lets a question read a choice question above it in its step, or of a step before', () => {
        expect(questionCodes(withSecond(since(relative('reason'))))).toEqual([]);
        const later = updateStep(checkIn(), 'departure', 'relatives', { questions: [since(relative('reason'))] });
        expect(questionCodes(later)).toEqual([]);
    });

    it('refuses a rule on itself, on a question below it, or on a later step', () => {
        const self = since(relative('since'));
        expect(questionCodes(withSecond(self))).toEqual([
            { code: 'conditionReadsLater', stepId: 'who', questionId: 'since' },
        ]);
        const below = withSecond(since(), { ...reason(), when: relative('since') });
        expect(questionCodes(below)).toEqual([{ code: 'conditionReadsLater', stepId: 'who', questionId: 'reason' }]);
        const onLaterStep = withSecond(since(relative('x', 'relatives')));
        expect(questionCodes(onLaterStep)[0]?.code).toBe('conditionReadsLater');
    });

    it('applies S1 unchanged: a choice question, known options, no empty rule', () => {
        const notChoice = withSecond({ ...since(), id: 'third' }, reason());
        const third = { ...since(), id: 'next', when: relative('third') };
        const journey = updateStep(notChoice, 'departure', 'who', {
            questions: [...(stepIn(notChoice, 'who').questions ?? []), third],
        });
        expect(questionCodes(journey)).toEqual([{ code: 'conditionNotChoice', stepId: 'who', questionId: 'next' }]);
        const unknown: StepCondition = {
            match: 'all',
            rules: [{ kind: 'answer', stepId: 'who', questionId: 'reason', optionIds: [OTHER_OPTION_ID] }],
        };
        expect(questionCodes(withSecond(since(unknown)))[0]?.code).toBe('conditionUnknownOption');
        const empty: StepCondition = { match: 'any', rules: [] };
        expect(questionCodes(withSecond(since(empty)))[0]?.code).toBe('conditionEmpty');
    });

    it('allows a condition on a question only in the check-in', () => {
        const journey = withSurveyQuestion(checkIn());
        expect(questionCodes(journey)).toEqual([
            { code: 'conditionNotAllowed', stepId: 'j1:feedback', questionId: 'comment' },
        ]);
    });

    it('refuses a reorder that makes a condition read a question below it', () => {
        const journey = withSecond(since(relative('reason')));
        const swapped = editJourney(
            journey,
            replace(journey, 'who', { questions: [...(stepIn(journey, 'who').questions ?? [])].reverse() }),
        );
        expect(swapped.ok === false && swapped.problem).toBe('conditionReadsLater');
    });

    it('drops rules whose question or option is gone, and the condition with its last rule', () => {
        const journey = withSecond(since(relative('reason')));
        const reasonGone = editJourney(journey, replace(journey, 'who', { questions: [since(relative('reason'))] }));
        expect(reasonGone.ok && stepIn(reasonGone.value, 'who').questions?.[0].when).toBeUndefined();
    });

    it('keeps the rules on the right step when a step is split or copied', () => {
        const journey = withSecond(since(relative('reason')));
        const split = editJourney(journey, { type: 'splitStep', phase: 'departure', stepId: 'who', ids: ['who-2'] });
        expect(split.ok && stepIn(split.value, 'who-2').questions?.[0].when?.rules[0]).toMatchObject({
            stepId: 'who',
            questionId: 'reason',
        });
        const copy = duplicateJourney([journey], 'j1', 'c') as Journey;
        const copiedWho = copy.phases.departure[1];
        const rule = copiedWho.questions?.[1].when?.rules[0];
        expect(rule).toMatchObject({ stepId: copiedWho.id, questionId: copiedWho.questions?.[0].id });
        expect(questionCodes(copy)).toEqual([]);
    });

    it('moves a rule along when the question it reads goes to a step of its own', () => {
        const second = { ...reason(), id: 'reason2' };
        const third = since(relative('reason2'));
        const journey = updateStep(checkIn(), 'departure', 'who', { questions: [reason(), second, third] });
        const split = editJourney(journey, {
            type: 'splitStep',
            phase: 'departure',
            stepId: 'who',
            ids: ['who-2', 'who-3'],
        });
        expect(split.ok && stepIn(split.value, 'who-3').questions?.[0].when?.rules[0]).toMatchObject({
            stepId: 'who-2',
            questionId: 'reason2',
        });
    });
});

describe('H1 to H4: the screen after the registration', () => {
    const card = (id: string, patch: Record<string, unknown> = {}) => ({ id, title: { de: 'Titel' }, ...patch });
    const withHandover = (handover: unknown, patch: Partial<Journey> = {}): Journey =>
        ({ ...checkIn(patch), handover } as Journey);
    const handoverCodes = (journey: Journey) =>
        journeyProblems(journey)
            .map((problem) => problem.code)
            .filter((code) => code.startsWith('handover'));

    it('takes no screen, null, or texts of its own with the platform cards', () => {
        expect(handoverCodes(checkIn())).toEqual([]);
        expect(handoverCodes(withHandover(null))).toEqual([]);
        expect(handoverCodes(withHandover({ headline: { de: 'Danke.' } }))).toEqual([]);
        expect(handoverCodes(withHandover({ cards: structuredClone(DEFAULT_HANDOVER.cards) }))).toEqual([]);
        expect(handoverCodes(withHandover({ cards: [card('a')] }))).toEqual([]);
    });

    it('H1: one to six cards with a valid, unique id and a title', () => {
        expect(handoverCodes(withHandover({ cards: [] }))).toEqual(['handoverCards']);
        const seven = Array.from({ length: 7 }, (_, index) => card(`c${index}`));
        expect(handoverCodes(withHandover({ cards: seven }))).toEqual(['handoverCards']);
        expect(handoverCodes(withHandover({ cards: [card('a'), card('a')] }))).toEqual(['handoverCards']);
        expect(handoverCodes(withHandover({ cards: [card('new:card-1')] }))).toEqual(['handoverCards']);
        expect(handoverCodes(withHandover({ cards: [card('a', { title: { de: ' ' } })] }))).toEqual(['handoverCards']);
        expect(handoverCodes(withHandover({ cards: [card('a', { title: { en: 'Title' } })] }))).toEqual([]);
    });

    it('H2: a picture from the catalogue, or none', () => {
        expect(handoverCodes(withHandover({ cards: [card('a', { artwork: 'whyLocal.inPerson' })] }))).toEqual([]);
        expect(handoverCodes(withHandover({ cards: [card('a', { artwork: 'process.dance' })] }))).toEqual([
            'handoverArtwork',
        ]);
    });

    it('H2: an uploaded picture by its id, never together with a motif', () => {
        const id = '3f2b8c1e-5d4a-4b6f-9a7e-1c2d3e4f5a6b';
        expect(handoverCodes(withHandover({ cards: [card('a', { image: id })] }))).toEqual([]);
        expect(handoverCodes(withHandover({ cards: [card('a', { image: id.toUpperCase() })] }))).toEqual([]);
        expect(handoverCodes(withHandover({ cards: [card('a', { image: 'picture.png' })] }))).toEqual([
            'handoverImage',
        ]);
        expect(handoverCodes(withHandover({ cards: [card('a', { image: 42 })] }))).toEqual(['handoverImage']);
        expect(handoverCodes(withHandover({ cards: [card('a', { image: '' })] }))).toEqual(['handoverImage']);
        expect(handoverCodes(withHandover({ cards: [card('a', { image: id, artwork: 'process.write' })] }))).toEqual([
            'handoverImage',
        ]);
    });

    it('H3: every text at most 500 characters', () => {
        expect(handoverCodes(withHandover({ subline: { en: 'x'.repeat(500) } }))).toEqual([]);
        expect(handoverCodes(withHandover({ subline: { en: 'x'.repeat(501) } }))).toEqual(['handoverTooLong']);
        expect(handoverCodes(withHandover({ cards: [card('a', { text: { de: 'x'.repeat(501) } })] }))).toEqual([
            'handoverTooLong',
        ]);
    });

    it('H4: Mailberatung only, and no field the contract does not know', () => {
        const live = { ...standardJourney('LIVE_CHAT', 'l1', 1), handover: { headline: { de: 'Hallo' } } };
        expect(handoverCodes(live)).toEqual(['handoverNotAllowed']);
        expect(handoverCodes(withHandover({ headline: { de: 'Hi' }, machine: ['en'] }))).toEqual([
            'handoverNotAllowed',
        ]);
        expect(handoverCodes(withHandover({ cards: [card('a', { machine: ['en'] })] }))).toEqual([
            'handoverNotAllowed',
        ]);
    });

    it('stores only what the editor wrote, and nothing once all of it is empty', () => {
        const journey = checkIn();
        const own: JourneyHandover = {
            headline: { de: 'Danke.', en: '' },
            subline: { de: '  ' },
            cards: [
                { id: 'a', title: { de: 'A' }, text: { de: '' }, artwork: undefined },
                { id: 'b', title: { de: 'B' }, image: '3f2b8c1e-5d4a-4b6f-9a7e-1c2d3e4f5a6b' },
            ],
        };
        expect(setHandover(journey, own).handover).toEqual({
            headline: { de: 'Danke.' },
            cards: [
                { id: 'a', title: { de: 'A' } },
                { id: 'b', title: { de: 'B' }, image: '3f2b8c1e-5d4a-4b6f-9a7e-1c2d3e4f5a6b' },
            ],
        });
        expect('handover' in setHandover(journey, { headline: { de: '' } })).toBe(false);
        const result = editJourney(setHandover(journey, own), { type: 'setHandover', handover: undefined });
        expect(result.ok && 'handover' in result.value).toBe(false);
    });

    it("is the platform's: a Träger cannot change it", () => {
        const result = editJourney(
            checkIn(),
            { type: 'setHandover', handover: { headline: { de: 'Hallo' } } },
            { level: 'tenant', blocked: [] },
        );
        expect(result.ok === false && result.reason).toBe('phaseOfHigherLevel');
    });
});
