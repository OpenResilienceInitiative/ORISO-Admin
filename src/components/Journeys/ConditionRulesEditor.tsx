import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import classNames from 'classnames';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import { M3Button } from '../M3Button';
import { M3Select } from '../M3Select';
import { IconButton } from '../IconButton';
import { InputChipPicker } from '../InputChipPicker';
import type { LangMap } from '../ConversationModules/conversationModule';
import type { JourneyTopic, StepCondition } from './journey';
import {
    OTHER_OPTION_ID,
    isConditionComplete,
    isRuleOutdated,
    sameSource,
    sourceKey,
    toStepCondition,
    type ConditionSource,
    type EditableCondition,
    type EditableRule,
} from './stepConditions';
import styles from './styles.module.scss';

const popupContainer = (node: HTMLElement) => node.parentElement ?? document.body;

const textOf = (text: LangMap | undefined, language: string) => text?.[language] || text?.de || '';

/** The source a rule reads, in the editor's words: "Thema", "Angekreuzte Themen" or the question. */
export const sourceLabel = (source: ConditionSource, language: string, t: TFunction) => {
    if (source.kind === 'topic') return t('journeys.condition.source.topic');
    if (source.kind === 'topics') return t('journeys.condition.source.topics');
    return textOf(source.label, language) || t('journeys.condition.source.question');
};

export const emptyRule = (source: ConditionSource): EditableRule =>
    source.kind === 'answer'
        ? {
              kind: 'answer',
              stepId: source.stepId,
              questionId: source.questionId,
              questionVersion: source.version,
              optionIds: [],
          }
        : { kind: source.kind, topicIds: [] };

/** The question nearest above, else whatever was asked last: what a branch most often reads. */
export const defaultSource = (sources: ConditionSource[]) =>
    [...sources].reverse().find((source) => source.kind === 'answer') ?? sources[sources.length - 1];

interface Choice {
    id: string | number;
    label: string;
}

/** What a rule may pick from: the options of its question (also those gone since), or the topics. */
const choicesOf = (
    rule: EditableRule,
    source: ConditionSource | undefined,
    topics: JourneyTopic[],
    language: string,
    t: TFunction,
): Choice[] => {
    if (rule.kind !== 'answer') {
        const known: Choice[] = topics.map((topic) => ({ id: topic.id, label: topic.name }));
        const gone = rule.topicIds
            .filter((id) => !topics.some((topic) => topic.id === id))
            .map((id) => ({ id, label: `#${id}` }));
        return [...known, ...gone];
    }
    const options = source?.kind === 'answer' ? source.options : [];
    const known: Choice[] = options.map((option) => ({
        id: option.id,
        label: textOf(option.label, language) || option.id,
    }));
    if (source?.kind === 'answer' && source.other) {
        known.push({ id: OTHER_OPTION_ID, label: t('journeys.condition.otherOption') });
    }
    const gone = rule.optionIds
        .filter((id) => !known.some((choice) => choice.id === id))
        .map((id) => ({ id, label: t('journeys.condition.optionGone', { id }) }));
    return [...known, ...gone];
};

const withValues = (rule: EditableRule, source: ConditionSource | undefined, values: (string | number)[]) => {
    if (rule.kind !== 'answer') return { ...rule, topicIds: values.map(Number) };
    // Chosen anew, the rule reads the question as it is now.
    const version = source?.kind === 'answer' ? { questionVersion: source.version } : {};
    return { ...rule, ...version, optionIds: values.map(String) };
};

export interface ConditionRulesEditorProps {
    condition: EditableCondition;
    sources: ConditionSource[];
    topics: JourneyTopic[];
    language: string;
    onChange: (condition: EditableCondition) => void;
    disabled?: boolean;
    /** Names the editor for screen readers and tests. */
    testId?: string;
}

/**
 * Rules on earlier answers, the topic or the ticked topics, joined by "and" or "or". Shared by the
 * condition of a check-in step and the matching criteria of a Beratungsstelle. A rule whose
 * question, option or version changed since it was written is marked as outdated.
 */
export const ConditionRulesEditor = ({
    condition,
    sources,
    topics,
    language,
    onChange,
    disabled = false,
    testId,
}: ConditionRulesEditorProps) => {
    const { t } = useTranslation();
    const { match, rules } = condition;
    const setRules = (next: EditableRule[]) => onChange({ match, rules: next });
    const setRule = (index: number, rule: EditableRule) =>
        setRules(rules.map((candidate, i) => (i === index ? rule : candidate)));

    return (
        <div className={styles.conditionRules} data-testid={testId}>
            {rules.length > 1 && (
                <M3Select<EditableCondition['match']>
                    aria-label={t('journeys.condition.match')}
                    value={match}
                    disabled={disabled}
                    options={[
                        { value: 'all', label: t('journeys.condition.matchAll') },
                        { value: 'any', label: t('journeys.condition.matchAny') },
                    ]}
                    onChange={(value: EditableCondition['match']) => onChange({ match: value, rules })}
                    getPopupContainer={popupContainer}
                />
            )}
            {rules.map((rule, index) => {
                const source = sources.find((candidate) => sameSource(candidate, rule));
                const choices = choicesOf(rule, source, topics, language, t);
                const chosen = rule.kind === 'answer' ? rule.optionIds : rule.topicIds;
                const outdated = isRuleOutdated(rule, sources);
                const sourceOptions = sources.map((candidate) => ({
                    value: sourceKey(candidate),
                    label: sourceLabel(candidate, language, t),
                }));
                if (!source) sourceOptions.push({ value: sourceKey(rule), label: t('journeys.condition.sourceGone') });
                return (
                    // eslint-disable-next-line react/no-array-index-key -- rules have no identity of their own
                    <div key={index} className={styles.conditionRule} data-testid="journey-condition-rule">
                        {index > 0 && (
                            <span className={styles.conditionJoin}>
                                {t(match === 'any' ? 'journeys.condition.or' : 'journeys.condition.and')}
                            </span>
                        )}
                        <div className={styles.conditionRuleHead}>
                            <M3Select<string>
                                aria-label={t('journeys.condition.source.label', { number: index + 1 })}
                                value={sourceKey(rule)}
                                disabled={disabled}
                                options={sourceOptions}
                                onChange={(key: string) => {
                                    const picked = sources.find((candidate) => sourceKey(candidate) === key);
                                    if (picked) setRule(index, emptyRule(picked));
                                }}
                                getPopupContainer={popupContainer}
                            />
                            <span className={styles.help}>{t('journeys.condition.is')}</span>
                            <IconButton
                                icon={<DeleteOutline />}
                                size={32}
                                disabled={disabled}
                                ariaLabel={t('journeys.condition.removeRule', { number: index + 1 })}
                                onClick={() => setRules(rules.filter((_, i) => i !== index))}
                            />
                        </div>
                        {outdated && (
                            <span
                                className={classNames(styles.chip, styles.chipUsed)}
                                data-testid="journey-condition-outdated"
                            >
                                {t('journeys.condition.outdated')}
                            </span>
                        )}
                        <InputChipPicker
                            ariaLabel={t('journeys.condition.values', { number: index + 1 })}
                            disabled={disabled}
                            options={choices.map((choice, i) => ({ value: i, label: choice.label }))}
                            value={chosen
                                .map((id) => choices.findIndex((choice) => choice.id === id))
                                .filter((i) => i >= 0)}
                            onChange={(next) =>
                                setRule(
                                    index,
                                    withValues(
                                        rule,
                                        source,
                                        next.map((i) => choices[i].id),
                                    ),
                                )
                            }
                            addLabel={t('journeys.condition.addValue')}
                            removeLabel={(label) => t('journeys.condition.removeValue', { name: label })}
                        />
                    </div>
                );
            })}
            {sources.length > 0 && !disabled && (
                <div>
                    <M3Button
                        variant="text"
                        icon={<Add />}
                        onClick={() => setRules([...rules, emptyRule(defaultSource(sources))])}
                    >
                        {t('journeys.condition.addRule')}
                    </M3Button>
                </div>
            )}
        </div>
    );
};

/** "Nur wenn „Grund“ ist „Angehörige/r“ und Thema ist Glücksspiel": a condition in one line. */
export const conditionText = (
    condition: EditableCondition | undefined,
    sources: ConditionSource[],
    topics: JourneyTopic[],
    language: string,
    t: TFunction,
) => {
    if (!condition || condition.rules.length === 0) return t('journeys.condition.always');
    const ruleText = (rule: EditableRule) => {
        const source = sources.find((candidate) => sameSource(candidate, rule));
        const values = choicesOf(rule, source, topics, language, t)
            .filter((choice) =>
                (rule.kind === 'answer' ? rule.optionIds : rule.topicIds).some((id) => id === choice.id),
            )
            .map((choice) => `„${choice.label}“`)
            .join(t('journeys.condition.orJoin'));
        return t('journeys.condition.rule', {
            source: source ? sourceLabel(source, language, t) : t('journeys.condition.sourceGone'),
            values,
        });
    };
    return t('journeys.condition.only', {
        rules: condition.rules
            .map(ruleText)
            .join(t(condition.match === 'any' ? 'journeys.condition.anyJoin' : 'journeys.condition.allJoin')),
    });
};

const SECTION_TEXTS = {
    step: {
        help: 'journeys.condition.help',
        noSources: 'journeys.condition.noSources',
        showOnlyWhen: 'journeys.condition.showOnlyWhen',
    },
    question: {
        help: 'journeys.question.condition.help',
        noSources: 'journeys.question.condition.noSources',
        showOnlyWhen: 'journeys.question.condition.showOnlyWhen',
    },
} as const;

export interface ConditionSectionProps {
    /** Whose condition it is: the texts say "step" or "question". */
    of: 'step' | 'question';
    condition: StepCondition | undefined;
    sources: ConditionSource[];
    topics: JourneyTopic[];
    language: string;
    onChange: (condition: StepCondition | undefined) => void;
    /** Unique within the dialog: names the heading and, with suffixes, the tests. */
    id: string;
    testId: string;
}

/** The condition of a check-in step or of one of its questions: add it, edit its rules, remove it. */
export const ConditionSection = ({
    of,
    condition,
    sources,
    topics,
    language,
    onChange,
    id,
    testId,
}: ConditionSectionProps) => {
    const { t } = useTranslation();
    const texts = SECTION_TEXTS[of];
    const Heading = of === 'step' ? 'h3' : 'h4';
    return (
        <section
            className={classNames(styles.block, { [styles.conditionOfQuestion]: of === 'question' })}
            aria-labelledby={`${id}-title`}
            data-testid={testId}
        >
            <div className={styles.blockHeader}>
                <Heading className={styles.blockTitle} id={`${id}-title`}>
                    {t('journeys.condition.title')}
                </Heading>
                {condition && (
                    <M3Button variant="text" onClick={() => onChange(undefined)}>
                        {t('journeys.condition.remove')}
                    </M3Button>
                )}
            </div>
            {!condition && (
                <>
                    <p className={styles.help}>{t(sources.length > 0 ? texts.help : texts.noSources)}</p>
                    {sources.length > 0 && (
                        <div>
                            <M3Button
                                variant="outlined"
                                icon={<Add />}
                                onClick={() =>
                                    onChange(
                                        toStepCondition({ match: 'all', rules: [emptyRule(defaultSource(sources))] }),
                                    )
                                }
                            >
                                {t('journeys.condition.add')}
                            </M3Button>
                        </div>
                    )}
                </>
            )}
            {condition && (
                <>
                    <p className={styles.help}>{t(texts.showOnlyWhen)}</p>
                    <ConditionRulesEditor
                        condition={condition}
                        sources={sources}
                        topics={topics}
                        language={language}
                        onChange={(next) => onChange(next.rules.length > 0 ? toStepCondition(next) : undefined)}
                        testId={`${testId}-rules`}
                    />
                    {!isConditionComplete(condition) && (
                        <p className={styles.help}>
                            <output>{t('journeys.condition.incomplete')}</output>
                        </p>
                    )}
                </>
            )}
        </section>
    );
};
