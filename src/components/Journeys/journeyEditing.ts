import type { ConversationType, Question } from '../ConversationModules/conversationModule';
import {
    ADDONS,
    HANDOVER_ARTWORKS,
    HANDOVER_LIMITS,
    JOURNEY_PHASES,
    addStep,
    allowsStatistics,
    answerUseOf,
    assignRegistrationTopic,
    canHaveCondition,
    canHaveHandover,
    canRemoveStep,
    duplicateJourney,
    editablePhases,
    isTopicPreselected,
    mayShareScreen,
    moveStep,
    newJourney,
    removeStep,
    setHandover,
    setRoutes,
    setSameScreen,
    setTopicPreselected,
    splitQuestionStep,
    stepAfterAccount,
    unassignRegistrationTopic,
    updateStep,
    withAccountLast,
    type Journey,
    type JourneyHandover,
    type JourneyLevel,
    type JourneyPhase,
    type JourneyRoutes,
    type JourneyStep,
    type MoveTarget,
    type NewStep,
    type StepCondition,
} from './journey';
import { isDraftId } from './ids';
import { OTHER_OPTION_ID, isChoiceQuestion, offersOption, withoutStaleConditions } from './stepConditions';

/**
 * The one way to change journeys. Every dialog sends a command with the editing context and gets
 * the changed journeys back, or a refusal it can show; the save path can run the same check. The
 * rules live here and in `journey.ts`, never in a dialog.
 */

/** Who is editing: the level, and the building blocks Funktionszugriff switched off. */
export interface EditingContext {
    level: JourneyLevel;
    blocked: readonly string[];
    /** The installation's journeys, for the rules that look across journeys (ADR-040 decision 1). */
    journeys?: readonly Journey[];
}

export const PLATFORM_EDITING: EditingContext = { level: 'platform', blocked: [] };

/** Changes inside one journey. */
export type JourneyCommand =
    | { type: 'addStep'; phase: JourneyPhase; step: NewStep; id: string; after?: string }
    /** `toIndex`: an index (the arrows) or a drop right before/after another card. */
    | { type: 'moveStep'; phase: JourneyPhase; stepId: string; toIndex: MoveTarget }
    | { type: 'removeStep'; phase: JourneyPhase; stepId: string }
    /** The step dialog's result. Its kind and building block cannot change. */
    | { type: 'replaceStep'; phase: JourneyPhase; step: JourneyStep }
    | { type: 'updateStep'; phase: JourneyPhase; stepId: string; patch: Partial<Omit<JourneyStep, 'id' | 'kind'>> }
    | { type: 'splitStep'; phase: JourneyPhase; stepId: string; ids: string[] }
    /** Check-in: the step goes on the screen of the step before it, or on a screen of its own. */
    | { type: 'setSameScreen'; phase: JourneyPhase; stepId: string; linked: boolean }
    | { type: 'preselectTopic'; on: boolean }
    | { type: 'rename'; name: string }
    | { type: 'setSurvey'; anonymous: boolean }
    | { type: 'setRoutes'; routes: JourneyRoutes }
    /** The screen after the registration; `undefined` brings back the platform's. */
    | { type: 'setHandover'; handover: JourneyHandover | undefined };

/** Changes to the journeys of an installation. */
export type JourneysCommand =
    | { type: 'edit'; journeyId: string; command: JourneyCommand }
    | { type: 'create'; conversationType: ConversationType; id: string }
    | { type: 'duplicate'; sourceId: string; id: string; name: string }
    | { type: 'delete'; journeyId: string }
    | { type: 'assignRegistration'; journeyId: string; topicId: number }
    | { type: 'unassignRegistration'; journeyId: string; topicId: number };

/**
 * Why a change was refused: the phase belongs to a higher level, the journey as a whole is the
 * platform's, or the journey's own rules say no (a must step, the order, a building block).
 */
export type Refusal = 'phaseOfHigherLevel' | 'platformOnly' | 'againstTheRules' | 'unknownJourney';

export type EditResult<T> =
    | { ok: true; value: T }
    | { ok: false; reason: Refusal; /** The rule the change would break. */ problem?: JourneyProblemCode };

const refuse = <T>(reason: Refusal, problem?: JourneyProblemCode): EditResult<T> =>
    problem ? { ok: false, reason, problem } : { ok: false, reason };
const accept = <T>(value: T): EditResult<T> => ({ ok: true, value });

const phaseOf = (command: JourneyCommand): JourneyPhase | undefined => {
    switch (command.type) {
        case 'addStep':
        case 'moveStep':
        case 'removeStep':
        case 'replaceStep':
        case 'updateStep':
        case 'splitStep':
        case 'setSameScreen':
            return command.phase;
        case 'preselectTopic':
            return 'departure';
        case 'setHandover':
            // The screen after the registration belongs to the check-in, like the registration itself.
            return 'departure';
        default:
            return undefined;
    }
};

const stepIn = (journey: Journey, phase: JourneyPhase, id: string) =>
    journey.phases[phase].find((step) => step.id === id);

/** The model answers an impossible change with the journey unchanged. */
const changed = (before: Journey, after: Journey): EditResult<Journey> =>
    after === before ? refuse('againstTheRules') : accept(after);

const run = (journey: Journey, command: JourneyCommand, context: EditingContext): EditResult<Journey> => {
    switch (command.type) {
        case 'addStep':
            return changed(
                journey,
                addStep(journey, command.phase, command.step, command.id, command.after, context.blocked),
            );
        case 'moveStep':
            return changed(journey, moveStep(journey, command.phase, command.stepId, command.toIndex));
        case 'removeStep':
            return changed(journey, removeStep(journey, command.phase, command.stepId));
        case 'replaceStep': {
            const before = stepIn(journey, command.phase, command.step.id);
            if (
                !before ||
                before.kind !== command.step.kind ||
                before.core !== command.step.core ||
                before.addon !== command.step.addon
            ) {
                return refuse('againstTheRules');
            }
            return accept(updateStep(journey, command.phase, command.step.id, command.step));
        }
        case 'updateStep': {
            if (!stepIn(journey, command.phase, command.stepId)) return refuse('againstTheRules');
            const patch = { ...command.patch } as Partial<JourneyStep>;
            delete patch.core;
            delete patch.addon;
            return accept(updateStep(journey, command.phase, command.stepId, patch));
        }
        case 'splitStep': {
            const next = splitQuestionStep(
                journey,
                command.phase,
                command.stepId,
                (index) => command.ids[index - 1] ?? `${command.stepId}-${index}`,
            );
            return changed(journey, next);
        }
        case 'setSameScreen':
            return changed(journey, setSameScreen(journey, command.phase, command.stepId, command.linked));
        case 'preselectTopic':
            return changed(journey, setTopicPreselected(journey, command.on));
        case 'rename':
            return accept({ ...journey, name: command.name.trim() });
        case 'setSurvey':
            return accept({ ...journey, survey: { anonymous: command.anonymous } });
        case 'setRoutes':
            return accept(setRoutes(journey, command.routes));
        case 'setHandover':
            return accept(setHandover(journey, command.handover));
        default:
            return refuse('againstTheRules');
    }
};

// ---- the rules of a journey (ADR-036 decision 36, amended by ADR-040) ---------------------------

export const JOURNEY_PROBLEMS = [
    /** Decision 1: a check-in that asks the topic later must be the only registration journey. */
    'topicLaterNotOnlyRegistration',
    /** Decision 2: only check-in steps other than topic, centre, user name and consent have a condition. */
    'conditionNotAllowed',
    /** Decision 2: a condition has rules, and every rule has values. */
    'conditionEmpty',
    /** Decision 2 and Q1: a rule reads only what a step before asks, or a question above in the same step. */
    'conditionReadsLater',
    /** A rule on an answer reads a choice question. */
    'conditionNotChoice',
    /** A rule on an answer names only options of its question ("Etwas anderes" only where offered). */
    'conditionUnknownOption',
    /** A rule on the topic or the ticked topics names topic ids, positive integers. */
    'conditionInvalidTopic',
    /** An option id is letters, digits, `_` or `-` (at most 64), and never the id of "Etwas anderes". */
    'optionIdInvalid',
    /** An option id is unique within its question. */
    'optionIdDuplicate',
    /** A question id is unique within the whole journey. */
    'questionIdDuplicate',
    /** A question's version never goes below the stored one. */
    'versionLowered',
    /** An add-on step names an add-on the platform knows. */
    'unknownAddon',
    /** A Mailberatung check-in keeps "Thema wählen", "Benutzername und Passwort" and "Einwilligung". */
    'mustStepMissing',
    /** Decision 7: free text never goes into the statistics. */
    'statisticsOnFreeText',
    /** Decision 14: without a preselected centre, the centre is chosen before consent. */
    'agencyBeforeConsent',
    /** A check-in step shares the screen of the step before it only where both may share one. */
    'sameScreenNotAllowed',
    /** A1: in the check-in no step comes after user name, consent or e-mail (the account page). */
    'accountNotLast',
    /** H4: only Mailberatung has a screen after the registration, and it holds only the known fields. */
    'handoverNotAllowed',
    /** H1: one to six cards, each with an id (letters, digits, `_`, `-`, unique) and a title. */
    'handoverCards',
    /** H2: a card's picture is one of the Frontend's motifs. */
    'handoverArtwork',
    /** H3: no text after the registration is longer than 500 characters. */
    'handoverTooLong',
] as const;
export type JourneyProblemCode = (typeof JOURNEY_PROBLEMS)[number];

export interface JourneyProblem {
    code: JourneyProblemCode;
    journeyId: string;
    stepId?: string;
    questionId?: string;
}

const problemKey = (problem: JourneyProblem) =>
    [problem.code, problem.journeyId, problem.stepId ?? '', problem.questionId ?? ''].join('/');

/** Whether the check-in asks something before the topic. A topic set by the link is not asked. */
export const asksTopicLater = (journey: Journey) => {
    const at = journey.phases.departure.findIndex((step) => step.core === 'topic');
    return at > 0 && !isTopicPreselected(journey);
};

/** A question of the condition's own step it may read: the ones above the question (Q1). */
interface OwnStep {
    id: string;
    earlier: Question[];
}

/** The first rule a condition breaks, reading `before` (the check-in steps before its step). */
const conditionBreak = (
    when: StepCondition,
    before: readonly JourneyStep[],
    own?: OwnStep,
): JourneyProblemCode | undefined => {
    const { rules } = when;
    if (
        rules.length === 0 ||
        rules.some((rule) => (rule.kind === 'answer' ? rule.optionIds : rule.topicIds).length === 0)
    ) {
        return 'conditionEmpty';
    }
    if (
        rules.some(
            (rule) =>
                rule.kind !== 'answer' &&
                rule.topicIds.some((id) => typeof id !== 'number' || !Number.isInteger(id) || id <= 0),
        )
    ) {
        return 'conditionInvalidTopic';
    }
    const questionBefore = (stepId: string, questionId: string) =>
        own && stepId === own.id
            ? own.earlier.find((question) => question.id === questionId)
            : before
                  .find((candidate) => candidate.id === stepId)
                  ?.questions?.find((question) => question.id === questionId);
    const readsEarlier = rules.every((rule) => {
        if (rule.kind === 'topic') return before.some((candidate) => candidate.core === 'topic');
        if (rule.kind === 'topics') return before.some((candidate) => candidate.addon === 'topics');
        return questionBefore(rule.stepId, rule.questionId) !== undefined;
    });
    if (!readsEarlier) return 'conditionReadsLater';
    const answerRules = rules.flatMap((rule) => {
        if (rule.kind !== 'answer') return [];
        const question = questionBefore(rule.stepId, rule.questionId);
        return question ? [{ rule, question }] : [];
    });
    if (answerRules.some(({ question }) => !isChoiceQuestion(question))) return 'conditionNotChoice';
    if (answerRules.some(({ rule, question }) => rule.optionIds.some((id) => !offersOption(question, id)))) {
        return 'conditionUnknownOption';
    }
    return undefined;
};

const conditionProblems = (journey: Journey): JourneyProblem[] =>
    JOURNEY_PHASES.flatMap((phase) =>
        journey.phases[phase].flatMap((step, index): JourneyProblem[] => {
            const before = journey.phases.departure.slice(0, index);
            const problems: JourneyProblem[] = [];
            if (step.when) {
                const code = canHaveCondition(step, phase) ? conditionBreak(step.when, before) : 'conditionNotAllowed';
                if (code) problems.push({ code, journeyId: journey.id, stepId: step.id });
            }
            (step.questions ?? []).forEach((question, position, questions) => {
                if (!question.when) return;
                const code =
                    phase === 'departure'
                        ? conditionBreak(question.when, before, { id: step.id, earlier: questions.slice(0, position) })
                        : 'conditionNotAllowed';
                if (code) problems.push({ code, journeyId: journey.id, stepId: step.id, questionId: question.id });
            });
            return problems;
        }),
    );

const OPTION_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** A draft id is replaced by an id of the server before the server checks it. */
const isValidOptionId = (id: string) => isDraftId(id) || (OPTION_ID.test(id) && id !== OTHER_OPTION_ID);

const stepsOf = (journey: Journey) =>
    JOURNEY_PHASES.flatMap((phase) => journey.phases[phase].map((step) => ({ phase, step })));

const optionProblems = (journey: Journey): JourneyProblem[] =>
    stepsOf(journey).flatMap(({ step }) =>
        (step.questions ?? []).flatMap((question): JourneyProblem[] => {
            const at = { journeyId: journey.id, stepId: step.id, questionId: question.id };
            const ids = (question.options ?? []).map((option) => option.id);
            const problems: JourneyProblem[] = [];
            if (ids.some((id) => typeof id !== 'string' || !isValidOptionId(id))) {
                problems.push({ code: 'optionIdInvalid', ...at });
            }
            if (new Set(ids).size !== ids.length) problems.push({ code: 'optionIdDuplicate', ...at });
            return problems;
        }),
    );

const questionIdProblems = (journey: Journey): JourneyProblem[] => {
    const seen = new Set<string>();
    return stepsOf(journey).flatMap(({ step }) =>
        (step.questions ?? []).flatMap((question): JourneyProblem[] => {
            if (!seen.has(question.id)) {
                seen.add(question.id);
                return [];
            }
            return [{ code: 'questionIdDuplicate', journeyId: journey.id, stepId: step.id, questionId: question.id }];
        }),
    );
};

/** Stored answers keep the meaning of their version, so a version only ever goes up (ADR-018 amendment). */
const versionProblems = (journey: Journey, stored: Journey | undefined): JourneyProblem[] => {
    if (!stored) return [];
    const storedVersions = new Map(
        stepsOf(stored).flatMap(({ step }) =>
            (step.questions ?? []).map((question) => [`${step.id}/${question.id}`, question.version] as const),
        ),
    );
    return stepsOf(journey).flatMap(({ step }) =>
        (step.questions ?? [])
            .filter((question) => question.version < (storedVersions.get(`${step.id}/${question.id}`) ?? 0))
            .map(
                (question): JourneyProblem => ({
                    code: 'versionLowered',
                    journeyId: journey.id,
                    stepId: step.id,
                    questionId: question.id,
                }),
            ),
    );
};

const addonProblems = (journey: Journey): JourneyProblem[] =>
    stepsOf(journey)
        .filter(({ step }) => step.kind === 'addon' && !(ADDONS as readonly unknown[]).includes(step.addon))
        .map(({ step }): JourneyProblem => ({ code: 'unknownAddon', journeyId: journey.id, stepId: step.id }));

const REQUIRED_CHECK_IN = ['topic', 'username', 'consent'] as const;

const mustStepProblems = (journey: Journey): JourneyProblem[] => {
    const { departure } = journey.phases;
    if (journey.conversationType !== 'AGENCY_COUNSELLING' || departure.length === 0) return [];
    const missing = REQUIRED_CHECK_IN.some(
        (core) => !departure.some((step) => step.kind === 'core' && step.core === core),
    );
    return missing ? [{ code: 'mustStepMissing', journeyId: journey.id }] : [];
};

const statisticsProblems = (journey: Journey): JourneyProblem[] =>
    JOURNEY_PHASES.flatMap((phase) =>
        journey.phases[phase].flatMap((step) =>
            (step.questions ?? [])
                .filter((question) => answerUseOf(question).statistics && !allowsStatistics(question))
                .map(
                    (question): JourneyProblem => ({
                        code: 'statisticsOnFreeText',
                        journeyId: journey.id,
                        stepId: step.id,
                        questionId: question.id,
                    }),
                ),
        ),
    );

/**
 * L1: the link to the step before is a boolean. L2: only in the check-in, never on its first step.
 * L3: the step and the step before it both may share a screen.
 */
const sameScreenProblems = (journey: Journey): JourneyProblem[] =>
    JOURNEY_PHASES.flatMap((phase) =>
        journey.phases[phase].flatMap((step, index, steps): JourneyProblem[] => {
            const linked: unknown = step.withPrevious;
            if (linked === undefined || linked === false) return [];
            if (linked === true && phase === 'departure' && mayShareScreen(steps, index)) return [];
            return [{ code: 'sameScreenNotAllowed', journeyId: journey.id, stepId: step.id }];
        }),
    );

const accountProblems = (journey: Journey): JourneyProblem[] => {
    const after = stepAfterAccount(journey.phases.departure);
    return after ? [{ code: 'accountNotLast', journeyId: journey.id, stepId: after.id }] : [];
};

const HANDOVER_KEYS = ['headline', 'subline', 'cta', 'cards'];
const CARD_KEYS = ['id', 'title', 'text', 'artwork'];
const CARD_ID = /^[A-Za-z0-9_-]{1,64}$/;

const onlyKeys = (value: object, keys: readonly string[]) => Object.keys(value).every((key) => keys.includes(key));
const texts = (text: unknown): unknown[] => (text && typeof text === 'object' ? Object.values(text) : []);
const hasTitle = (title: unknown) => texts(title).some((value) => typeof value === 'string' && value.trim() !== '');

/** The first of H1 to H4 the screen after the registration breaks; the server refuses the same. */
export const handoverProblem = (journey: Journey): JourneyProblemCode | undefined => {
    const { handover }: { handover?: unknown } = journey;
    if (handover === undefined || handover === null) return undefined;
    if (!canHaveHandover(journey) || typeof handover !== 'object' || !onlyKeys(handover, HANDOVER_KEYS)) {
        return 'handoverNotAllowed';
    }
    const { headline, subline, cta, cards } = handover as JourneyHandover;
    if (cards !== undefined) {
        if (!Array.isArray(cards) || cards.length === 0 || cards.length > HANDOVER_LIMITS.cards) return 'handoverCards';
        if (cards.some((card) => !card || typeof card !== 'object' || !onlyKeys(card, CARD_KEYS))) {
            return 'handoverNotAllowed';
        }
        const ids = cards.map((card) => card.id);
        if (
            ids.some((id) => typeof id !== 'string' || !CARD_ID.test(id)) ||
            new Set(ids).size !== ids.length ||
            cards.some((card) => !hasTitle(card.title))
        ) {
            return 'handoverCards';
        }
        if (cards.some((card) => card.artwork !== undefined && !HANDOVER_ARTWORKS.includes(card.artwork))) {
            return 'handoverArtwork';
        }
    }
    const all = [headline, subline, cta, ...(cards ?? []).flatMap((card) => [card.title, card.text])].flatMap(texts);
    if (all.some((value) => typeof value === 'string' && value.length > HANDOVER_LIMITS.text)) return 'handoverTooLong';
    return undefined;
};

const handoverProblems = (journey: Journey): JourneyProblem[] => {
    const code = handoverProblem(journey);
    return code ? [{ code, journeyId: journey.id }] : [];
};

const isRegistrationJourney = (journey: Journey) =>
    journey.conversationType === 'AGENCY_COUNSELLING' && journey.routes.registration.length > 0;

/**
 * Everything that breaks a rule of this journey. `journeys` are the installation's journeys, for
 * the rule across journeys; without them that rule is judged by this journey alone. `stored` is
 * the journey as loaded, for the rule on versions.
 */
export const journeyProblems = (
    journey: Journey,
    journeys: readonly Journey[] = [journey],
    stored?: Journey,
): JourneyProblem[] => {
    const problems: JourneyProblem[] = [];
    // A journey reached by links alone is not chosen by the topic, so it may ask it anywhere.
    if (asksTopicLater(journey) && isRegistrationJourney(journey)) {
        if (journeys.some((other) => other.id !== journey.id && isRegistrationJourney(other))) {
            problems.push({ code: 'topicLaterNotOnlyRegistration', journeyId: journey.id });
        }
    }
    problems.push(
        ...conditionProblems(journey),
        ...statisticsProblems(journey),
        ...optionProblems(journey),
        ...questionIdProblems(journey),
        ...versionProblems(journey, stored),
        ...addonProblems(journey),
        ...mustStepProblems(journey),
        ...sameScreenProblems(journey),
        ...accountProblems(journey),
        ...handoverProblems(journey),
    );
    const { departure } = journey.phases;
    const needsAgency =
        journey.conversationType === 'AGENCY_COUNSELLING' &&
        (journey.routes.registration.length > 0 || journey.routes.links.some((link) => link.agencyId === undefined));
    if (needsAgency) {
        const agency = departure.findIndex((step) => step.core === 'agency');
        const consent = departure.findIndex((step) => step.core === 'consent');
        if (agency < 0 || (consent >= 0 && consent < agency)) {
            problems.push({ code: 'agencyBeforeConsent', journeyId: journey.id });
        }
    }
    return problems;
};

/** The problems of every journey of an installation; `stored` are the journeys as loaded. */
export const installationProblems = (journeys: readonly Journey[], stored: readonly Journey[] = []): JourneyProblem[] =>
    journeys.flatMap((journey) =>
        journeyProblems(
            journey,
            journeys,
            stored.find((candidate) => candidate.id === journey.id),
        ),
    );

/**
 * The first rule a change breaks that was not broken before. A journey stored with a broken rule
 * stays editable; only a change that adds a break is refused.
 */
const newProblem = (before: JourneyProblem[], after: JourneyProblem[]) => {
    const known = new Set(before.map(problemKey));
    return after.find((problem) => !known.has(problemKey(problem)));
};

/** Below the platform only the steps of the phases that level owns change; the rest is the platform's. */
const allowedAtLevel = (command: JourneyCommand, context: EditingContext): Refusal | undefined => {
    if (context.level === 'platform') return undefined;
    const phase = phaseOf(command);
    if (phase === undefined) return 'platformOnly';
    return editablePhases(context.level).includes(phase) ? undefined : 'phaseOfHigherLevel';
};

/** Applies one change to one journey, or says why not. */
export const editJourney = (
    journey: Journey,
    command: JourneyCommand,
    context: EditingContext = PLATFORM_EDITING,
): EditResult<Journey> => {
    const denied = allowedAtLevel(command, context);
    if (denied) return refuse(denied);
    const result = run(journey, command, context);
    if (!result.ok) return result;
    const next = withoutStaleConditions(withAccountLast(result.value));
    const among = (candidate: Journey) =>
        context.journeys?.some((other) => other.id === journey.id)
            ? context.journeys.map((other) => (other.id === journey.id ? candidate : other))
            : [...(context.journeys ?? []), candidate];
    const broken = newProblem(journeyProblems(journey, among(journey)), journeyProblems(next, among(next)));
    return broken ? refuse('againstTheRules', broken.code) : accept(next);
};

const runOnJourneys = (
    journeys: Journey[],
    command: JourneysCommand,
    context: EditingContext,
): EditResult<Journey[]> => {
    if (command.type === 'edit') {
        const journey = journeys.find((candidate) => candidate.id === command.journeyId);
        if (!journey) return refuse('unknownJourney');
        const result = editJourney(journey, command.command, { ...context, journeys });
        if (result.ok === false) return refuse(result.reason, result.problem);
        return accept(journeys.map((candidate) => (candidate.id === journey.id ? result.value : candidate)));
    }
    if (context.level !== 'platform') return refuse('platformOnly');
    switch (command.type) {
        case 'create':
            return accept([...journeys, newJourney(journeys, command.conversationType, command.id)]);
        case 'duplicate': {
            const copy = duplicateJourney(journeys, command.sourceId, command.id, command.name);
            return copy ? accept([...journeys, copy]) : refuse('unknownJourney');
        }
        case 'delete':
            return journeys.some((journey) => journey.id === command.journeyId)
                ? accept(journeys.filter((journey) => journey.id !== command.journeyId))
                : refuse('unknownJourney');
        case 'assignRegistration': {
            const next = assignRegistrationTopic(journeys, command.journeyId, command.topicId);
            return next === journeys ? refuse('againstTheRules') : accept(next);
        }
        case 'unassignRegistration':
            return accept(unassignRegistrationTopic(journeys, command.journeyId, command.topicId));
        default:
            return refuse('againstTheRules');
    }
};

/** Applies one change to the journeys of an installation, or says why not. */
export const editJourneys = (
    journeys: Journey[],
    command: JourneysCommand,
    context: EditingContext = PLATFORM_EDITING,
): EditResult<Journey[]> => {
    const result = runOnJourneys(journeys, command, context);
    if (!result.ok) return result;
    const broken = newProblem(installationProblems(journeys), installationProblems(result.value));
    return broken ? refuse('againstTheRules', broken.code) : result;
};

/** Whether a change would be accepted: for showing or hiding the control that sends it. */
export const mayEditJourney = (journey: Journey, command: JourneyCommand, context: EditingContext) =>
    editJourney(journey, command, context).ok;

export const mayEditJourneys = (journeys: Journey[], command: JourneysCommand, context: EditingContext) =>
    editJourneys(journeys, command, context).ok;

/** Whether this level may remove the step at all (independent of the step's position). */
export const mayRemove = (step: JourneyStep, phase: JourneyPhase, context: EditingContext) =>
    canRemoveStep(step) && (context.level === 'platform' || editablePhases(context.level).includes(phase));

// ---- layers below the platform ------------------------------------------------------------------

/**
 * What a Träger or a Beratungsstelle changed in a platform journey: only the phases its level may
 * edit, stored on their own (ADR-036 decision 29). The platform journey itself never changes.
 */
export interface JourneyLayer {
    journeyId: string;
    level: Exclude<JourneyLevel, 'platform'>;
    /** The Träger (tenant) or Beratungsstelle (agency) the layer belongs to. */
    ownerId: string;
    phases: Partial<Record<JourneyPhase, JourneyStep[]>>;
}

const LEVEL_ORDER: Record<JourneyLevel, number> = { platform: 0, tenant: 1, agency: 2 };

/**
 * The journeys a level sees: the platform's, with the Träger layer on top and the Beratungsstelle
 * layer on top of that. Pass only the layers of the viewer's own Träger and centre.
 */
export const effectiveJourneys = (platform: Journey[], layers: JourneyLayer[]): Journey[] => {
    const ordered = [...layers].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
    return platform.map((journey) =>
        ordered
            .filter((layer) => layer.journeyId === journey.id)
            .reduce<Journey>((current, layer) => {
                const phases = { ...current.phases };
                editablePhases(layer.level).forEach((phase) => {
                    const steps = layer.phases[phase];
                    if (steps) phases[phase] = steps;
                });
                return { ...current, phases };
            }, journey),
    );
};

/**
 * The layers to store after a lower level edited: for each journey, the phases of that level that
 * differ from what it inherits (`inherited`: the platform journeys with the layers of the levels
 * above, without its own). A phase put back to the inherited one drops out of the layer. Every
 * platform journey stays as it was.
 */
export const layersFrom = (
    edited: Journey[],
    inherited: Journey[],
    level: Exclude<JourneyLevel, 'platform'>,
    ownerId: string,
): JourneyLayer[] =>
    edited.flatMap((journey) => {
        const before = inherited.find((candidate) => candidate.id === journey.id);
        if (!before) return [];
        const phases: JourneyLayer['phases'] = {};
        editablePhases(level).forEach((phase) => {
            if (JSON.stringify(journey.phases[phase]) !== JSON.stringify(before.phases[phase])) {
                phases[phase] = journey.phases[phase];
            }
        });
        return Object.keys(phases).length > 0 ? [{ journeyId: journey.id, level, ownerId, phases }] : [];
    });

/** What a level inherits: the platform journeys with the layers of the levels above it. */
export const inheritedJourneys = (platform: Journey[], layers: JourneyLayer[], level: JourneyLevel): Journey[] =>
    effectiveJourneys(
        platform,
        layers.filter((layer) => LEVEL_ORDER[layer.level] < LEVEL_ORDER[level]),
    );
