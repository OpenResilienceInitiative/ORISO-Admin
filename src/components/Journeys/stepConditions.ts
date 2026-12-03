import type { LangMap, Question } from '../ConversationModules/conversationModule';
import type { ConditionRule, Journey, JourneyStep, StepCondition } from './journey';

/** What a rule may read: the topic, the ticked topics, or a choice question asked before. */
export type ConditionSource =
    | { kind: 'topic' }
    | { kind: 'topics' }
    | {
          kind: 'answer';
          stepId: string;
          questionId: string;
          /** The question's current version; matching rules remember the one they were written for. */
          version: number;
          label: LangMap;
          options: { id: string; label: LangMap }[];
          /** The question also offers "Etwas anderes", chosen as `OTHER_OPTION_ID`. */
          other: boolean;
      };

/** A rule as the editor handles it: a step condition, or a matching rule that also knows a version. */
export type EditableRule = ConditionRule | (Extract<ConditionRule, { kind: 'answer' }> & { questionVersion?: number });

export interface EditableCondition {
    match: 'all' | 'any';
    rules: EditableRule[];
}

/** The option id of "Etwas anderes"; no option of a question may have it. */
export const OTHER_OPTION_ID = '__other';

export const isChoiceQuestion = (question: Question) => question.type === 'single' || question.type === 'multi';

/** Whether a rule on this question may name the option: one of its options, or "Etwas anderes" when offered. */
export const offersOption = (question: Pick<Question, 'options' | 'other'>, optionId: string) =>
    question.options.some((option) => option.id === optionId) || (optionId === OTHER_OPTION_ID && !!question.other);

export const sourcesOfStep = (step: JourneyStep): ConditionSource[] => {
    if (step.kind === 'core' && step.core === 'topic') return [{ kind: 'topic' }];
    if (step.kind === 'addon' && step.addon === 'topics') return [{ kind: 'topics' }];
    if (step.kind !== 'question') return [];
    return (step.questions ?? []).filter(isChoiceQuestion).map((question) => ({
        kind: 'answer' as const,
        stepId: step.id,
        questionId: question.id,
        version: question.version,
        label: question.label,
        options: question.options.map((option) => ({ id: option.id, label: option.label })),
        other: !!question.other,
    }));
};

/** What the condition of a check-in step may read: what the steps before it ask. */
export const conditionSources = (journey: Journey, stepId: string): ConditionSource[] => {
    const steps = journey.phases.departure;
    const at = steps.findIndex((step) => step.id === stepId);
    return steps.slice(0, Math.max(at, 0)).flatMap(sourcesOfStep);
};

/** A step condition as stored: the version an answer rule may carry belongs to matching only. */
export const toStepCondition = (condition: EditableCondition): StepCondition => ({
    match: condition.match,
    rules: condition.rules.map(
        (rule): ConditionRule =>
            rule.kind === 'answer'
                ? { kind: 'answer', stepId: rule.stepId, questionId: rule.questionId, optionIds: rule.optionIds }
                : rule,
    ),
});

export const sourceKey = (source: ConditionSource | EditableRule) =>
    source.kind === 'answer' ? `answer:${source.stepId}:${source.questionId}` : source.kind;

export const sameSource = (source: ConditionSource, rule: EditableRule) => sourceKey(source) === sourceKey(rule);

export const ruleValues = (rule: EditableRule): (string | number)[] =>
    rule.kind === 'answer' ? rule.optionIds : rule.topicIds;

export const isRuleComplete = (rule: EditableRule) => ruleValues(rule).length > 0;

export const isConditionComplete = (condition: EditableCondition | undefined) =>
    !condition || (condition.rules.length > 0 && condition.rules.every(isRuleComplete));

/**
 * Whether a rule still reads what it was written for: its question and every chosen option exist,
 * and, for a matching rule, the question has the version the rule was written against.
 */
export const isRuleOutdated = (rule: EditableRule, sources: ConditionSource[]) => {
    const source = sources.find((candidate) => sameSource(candidate, rule));
    if (!source) return true;
    if (rule.kind !== 'answer' || source.kind !== 'answer') return false;
    if ('questionVersion' in rule && rule.questionVersion !== undefined && rule.questionVersion !== source.version) {
        return true;
    }
    return rule.optionIds.some((id) => !offersOption(source, id));
};

/**
 * Rules whose question or option went away with an edit are dropped; a condition without rules
 * goes, and the step then always shows. A rule that reads a step now placed after it stays, so the
 * rules function can refuse the move that caused it.
 */
export const withoutStaleConditions = (journey: Journey): Journey => {
    const all = journey.phases.departure.flatMap(sourcesOfStep);
    let changed = false;
    const departure = journey.phases.departure.map((step) => {
        if (!step.when) return step;
        const rules = step.when.rules
            .map((rule): ConditionRule | undefined => {
                if (rule.kind !== 'answer') return rule;
                const source = all.find((candidate) => sameSource(candidate, rule));
                if (!source || source.kind !== 'answer') return undefined;
                const optionIds = rule.optionIds.filter((id) => offersOption(source, id));
                if (optionIds.length === rule.optionIds.length) return rule;
                return optionIds.length > 0 ? { ...rule, optionIds } : undefined;
            })
            .filter((rule): rule is ConditionRule => rule !== undefined);
        if (rules.length === step.when.rules.length && rules.every((rule, i) => rule === step.when?.rules[i])) {
            return step;
        }
        changed = true;
        const when: StepCondition | undefined = rules.length > 0 ? { ...step.when, rules } : undefined;
        return { ...step, when };
    });
    return changed ? { ...journey, phases: { ...journey.phases, departure } } : journey;
};

// ---- matching criteria of a Beratungsstelle (ADR-040 decision 11) ------------------------------

export type MatchingRule =
    | { kind: 'topics'; topicIds: number[] }
    | { kind: 'answer'; stepId: string; questionId: string; questionVersion: number; optionIds: string[] };

export interface MatchingCriteria {
    match: 'all' | 'any';
    rules: MatchingRule[];
}

export const EMPTY_CRITERIA: MatchingCriteria = { match: 'all', rules: [] };

/** The journeys of the registration: Mailberatung journeys reached by the registration route. */
export const registrationJourneys = (journeys: Journey[]) =>
    journeys.filter(
        (journey) => journey.conversationType === 'AGENCY_COUNSELLING' && journey.routes.registration.length > 0,
    );

/**
 * What a centre's criteria may read: the choice questions of the registration's check-ins and the
 * ticked topics. A criterion never depends on a layer, so only the platform's journeys count.
 */
export const matchingSources = (journeys: Journey[]): ConditionSource[] => {
    const steps = registrationJourneys(journeys).flatMap((journey) => journey.phases.departure);
    const sources = steps.flatMap(sourcesOfStep).filter((source) => source.kind !== 'topic');
    const seen = new Set<string>();
    return sources.filter((source) => {
        const key = sourceKey(source);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
};

/** The editor's rules as stored: an answer rule remembers the version of the question it was written for. */
export const toMatchingCriteria = (condition: EditableCondition, sources: ConditionSource[]): MatchingCriteria => ({
    match: condition.match,
    rules: condition.rules.flatMap((rule): MatchingRule[] => {
        if (rule.kind === 'topic') return [];
        if (rule.kind === 'topics') return [{ kind: 'topics', topicIds: rule.topicIds }];
        const source = sources.find((candidate) => sameSource(candidate, rule));
        const current = source?.kind === 'answer' ? source.version : 1;
        return [
            {
                kind: 'answer',
                stepId: rule.stepId,
                questionId: rule.questionId,
                // An outdated rule keeps its old version until someone edits it.
                questionVersion:
                    'questionVersion' in rule && rule.questionVersion !== undefined ? rule.questionVersion : current,
                optionIds: rule.optionIds,
            },
        ];
    }),
});
