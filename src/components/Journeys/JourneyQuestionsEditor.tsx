import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import Add from '@mui/icons-material/Add';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import AltRoute from '@mui/icons-material/AltRoute';
import ArrowDropDownCircle from '@mui/icons-material/ArrowDropDownCircleOutlined';
import CheckBoxOutlineBlank from '@mui/icons-material/CheckBoxOutlineBlank';
import CheckBoxOutlined from '@mui/icons-material/CheckBoxOutlined';
import Close from '@mui/icons-material/Close';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import RadioButtonChecked from '@mui/icons-material/RadioButtonChecked';
import RadioButtonUnchecked from '@mui/icons-material/RadioButtonUnchecked';
import ShortText from '@mui/icons-material/ShortText';
import { M3Button } from '../M3Button';
import { IconButton } from '../IconButton';
import { ToggleRow } from '../ToggleRow';
import {
    changeQuestionType,
    type LangMap,
    type Question,
    type QuestionType,
} from '../ConversationModules/conversationModule';
import { allowsStatistics, answerUseOf, moveItem, type JourneyTopic } from './journey';
import { AnswerUseSwitches } from './AnswerUseSwitches';
import { ConditionSection, conditionText } from './ConditionRulesEditor';
import { questionConditionSources, readsLaterQuestion, type ConditionSource } from './stepConditions';
import { nextId } from './ids';
import { TranslatableField, type TextChange } from './TranslatableField';
import { TEXT_LIMITS } from './journeyTextLimits';
import styles from './styles.module.scss';

/** What the editor picks: the question type, and for single choice also its look. */
export const QUESTION_LOOKS = ['text', 'radio', 'dropdown', 'multi', 'hint'] as const;
export type QuestionLook = (typeof QUESTION_LOOKS)[number];

const LOOK_ICONS: Record<QuestionLook, ReactElement> = {
    text: <ShortText />,
    radio: <RadioButtonChecked />,
    dropdown: <ArrowDropDownCircle />,
    multi: <CheckBoxOutlined />,
    hint: <InfoOutlined />,
};

export const lookOf = (question: Question): QuestionLook => {
    if (question.type === 'single') return question.display === 'dropdown' ? 'dropdown' : 'radio';
    return question.type as QuestionLook;
};

const withLook = (question: Question, look: QuestionLook): Question => {
    const type: QuestionType = look === 'radio' || look === 'dropdown' ? 'single' : look;
    const changed = changeQuestionType(question, type);
    const looked: Question =
        type === 'single' ? { ...changed, display: look === 'dropdown' ? 'dropdown' : 'radio' } : changed;
    // Free text never goes into the statistics.
    return question.use && !allowsStatistics(looked)
        ? { ...looked, use: { ...question.use, statistics: false } }
        : looked;
};

/** The mark in front of an answer, as the person will see it. */
const answerMark = (look: QuestionLook, index: number) => {
    if (look === 'multi') return <CheckBoxOutlineBlank />;
    if (look === 'dropdown') return <span className={styles.answerNumber}>{index + 1}.</span>;
    return <RadioButtonUnchecked />;
};

const blankQuestion = (look: QuestionLook): Question =>
    withLook(
        {
            id: nextId('question'),
            type: 'single',
            display: 'radio',
            required: false,
            label: {},
            options: [],
            version: 1,
        },
        look,
    );

interface JourneyQuestionsEditorProps {
    questions: Question[];
    language: string;
    /** Languages of this step a machine wrote and nobody has checked yet. */
    machine: string[];
    /** The translate button of the field at `path` (see `textEntries`); none without a translator. */
    translateAt?: (path: string) => (() => Promise<void>) | undefined;
    onChange: (questions: Question[], how: TextChange) => void;
    /** Check-in: each question says what its answer is used for. */
    askUse?: boolean;
    /**
     * Check-in: each question may carry a condition on what the steps before ask (`before`) and on
     * the choice questions above it in this step.
     */
    conditions?: { stepId: string; before: ConditionSource[]; topics: JourneyTopic[] };
}

/** Without the question, and without the rules of the others that named it. */
const withoutQuestion = (questions: Question[], index: number, stepId: string | undefined): Question[] => {
    const gone = questions[index];
    return questions
        .filter((_, i) => i !== index)
        .map((question) => {
            if (!question.when || stepId === undefined) return question;
            const rules = question.when.rules.filter(
                (rule) => !(rule.kind === 'answer' && rule.stepId === stepId && rule.questionId === gone.id),
            );
            if (rules.length === question.when.rules.length) return question;
            return { ...question, when: rules.length > 0 ? { ...question.when, rules } : undefined };
        });
};

/**
 * The questions of one step. The type is picked by its look, and every answer shows the mark the
 * person will see (circle, box, number), so the editor sees the question as it will be asked.
 */
export const JourneyQuestionsEditor = ({
    questions,
    language,
    machine,
    translateAt = () => undefined,
    onChange,
    askUse = false,
    conditions,
}: JourneyQuestionsEditorProps) => {
    const { t } = useTranslation();
    const isMachine = machine.includes(language);

    const replace = (index: number, question: Question, how: TextChange = 'typed') =>
        onChange(
            questions.map((current, i) => (i === index ? question : current)),
            how,
        );

    const asStep = { id: conditions?.stepId ?? '', kind: 'question' as const, title: {}, description: {}, questions };
    const sourcesAt = (index: number) => (conditions ? questionConditionSources(conditions.before, asStep, index) : []);
    /** A move that would let a condition read a question below its own is not offered. */
    const mayMove = (index: number, direction: -1 | 1) => {
        const moved = moveItem(questions, index, direction);
        return moved !== questions && !(conditions && readsLaterQuestion(moved, conditions.stepId));
    };

    return (
        <div className={styles.questions}>
            {questions.map((question, index) => {
                const look = lookOf(question);
                const isChoice = look === 'radio' || look === 'dropdown' || look === 'multi';
                const setText = (key: 'label' | 'help', next: LangMap, how: TextChange) =>
                    replace(index, { ...question, [key]: next }, how);
                return (
                    <section
                        key={question.id}
                        className={styles.block}
                        aria-labelledby={`${question.id}-heading`}
                        data-testid={`question-${question.id}`}
                    >
                        <div className={styles.blockHeader}>
                            <h3 className={styles.blockTitle} id={`${question.id}-heading`}>
                                {t(look === 'hint' ? 'journeys.question.hintNumber' : 'journeys.question.number', {
                                    number: index + 1,
                                })}
                            </h3>
                            {question.when && (
                                <span
                                    className={styles.chip}
                                    title={conditionText(
                                        question.when,
                                        sourcesAt(index),
                                        conditions?.topics ?? [],
                                        language,
                                        t,
                                    )}
                                    data-testid={`question-${question.id}-condition-badge`}
                                >
                                    <AltRoute aria-hidden />
                                    {t('journeys.condition.badge')}
                                </span>
                            )}
                            <span className={styles.rowActions}>
                                <IconButton
                                    icon={<ArrowUpward />}
                                    size={32}
                                    ariaLabel={t('journeys.question.moveUp', { number: index + 1 })}
                                    disabled={!mayMove(index, -1)}
                                    onClick={() => onChange(moveItem(questions, index, -1), 'typed')}
                                />
                                <IconButton
                                    icon={<ArrowDownward />}
                                    size={32}
                                    ariaLabel={t('journeys.question.moveDown', { number: index + 1 })}
                                    disabled={!mayMove(index, 1)}
                                    onClick={() => onChange(moveItem(questions, index, 1), 'typed')}
                                />
                                <IconButton
                                    icon={<DeleteOutline />}
                                    size={32}
                                    ariaLabel={t('journeys.question.remove', { number: index + 1 })}
                                    onClick={() =>
                                        onChange(withoutQuestion(questions, index, conditions?.stepId), 'typed')
                                    }
                                />
                            </span>
                        </div>

                        <div
                            className={styles.looks}
                            role="radiogroup"
                            aria-label={t('journeys.question.look', { number: index + 1 })}
                        >
                            {QUESTION_LOOKS.map((option) => (
                                <button
                                    key={option}
                                    type="button"
                                    role="radio"
                                    aria-checked={look === option}
                                    className={classNames(styles.look, { [styles.lookOn]: look === option })}
                                    onClick={() => replace(index, withLook(question, option))}
                                >
                                    {LOOK_ICONS[option]}
                                    {t(`journeys.question.looks.${option}`)}
                                </button>
                            ))}
                        </div>

                        <TranslatableField
                            label={t(look === 'hint' ? 'journeys.question.hintLabel' : 'journeys.question.label')}
                            value={question.label}
                            language={language}
                            machine={isMachine}
                            onTranslate={translateAt(`question:${question.id}:label`)}
                            onChange={(next, how) => setText('label', next, how)}
                            maxLength={TEXT_LIMITS.question}
                        />

                        {look === 'text' && (
                            <div className={styles.answerPreview} aria-hidden>
                                <ShortText />
                                {t('journeys.question.textPreview')}
                            </div>
                        )}

                        {isChoice && (
                            <ol className={styles.answers} aria-label={t('journeys.question.answers')}>
                                {question.options.map((option, optionIndex) => (
                                    <li key={option.id} className={styles.answer}>
                                        <span className={styles.answerMark} aria-hidden>
                                            {answerMark(look, optionIndex)}
                                        </span>
                                        <TranslatableField
                                            label={t('conversationModules.question.option', {
                                                number: optionIndex + 1,
                                            })}
                                            value={option.label}
                                            maxLength={TEXT_LIMITS.option}
                                            language={language}
                                            machine={isMachine}
                                            onTranslate={translateAt(`question:${question.id}:option:${option.id}`)}
                                            onChange={(next, how) =>
                                                replace(
                                                    index,
                                                    {
                                                        ...question,
                                                        options: question.options.map((entry, i) =>
                                                            i === optionIndex ? { ...entry, label: next } : entry,
                                                        ),
                                                    },
                                                    how,
                                                )
                                            }
                                        />
                                        <span className={styles.answerActions}>
                                            <IconButton
                                                icon={<ArrowUpward />}
                                                size={32}
                                                ariaLabel={t('journeys.question.answerUp', { number: optionIndex + 1 })}
                                                disabled={optionIndex === 0}
                                                onClick={() =>
                                                    replace(index, {
                                                        ...question,
                                                        options: moveItem(question.options, optionIndex, -1),
                                                    })
                                                }
                                            />
                                            <IconButton
                                                icon={<ArrowDownward />}
                                                size={32}
                                                ariaLabel={t('journeys.question.answerDown', {
                                                    number: optionIndex + 1,
                                                })}
                                                disabled={optionIndex === question.options.length - 1}
                                                onClick={() =>
                                                    replace(index, {
                                                        ...question,
                                                        options: moveItem(question.options, optionIndex, 1),
                                                    })
                                                }
                                            />
                                            <IconButton
                                                icon={<Close />}
                                                size={32}
                                                ariaLabel={t('journeys.question.removeAnswer', {
                                                    number: optionIndex + 1,
                                                })}
                                                disabled={question.options.length <= 2}
                                                onClick={() =>
                                                    replace(index, {
                                                        ...question,
                                                        options: question.options.filter((_, i) => i !== optionIndex),
                                                    })
                                                }
                                            />
                                        </span>
                                    </li>
                                ))}
                                {question.other && (
                                    <li className={classNames(styles.answer, styles.answerOther)}>
                                        <span className={styles.answerMark} aria-hidden>
                                            {answerMark(look, question.options.length)}
                                        </span>
                                        <span className={styles.answerOtherText}>
                                            {t('journeys.question.otherPreview')}
                                        </span>
                                    </li>
                                )}
                            </ol>
                        )}

                        {isChoice && (
                            <div className={styles.questionActions}>
                                <M3Button
                                    variant="text"
                                    icon={<Add />}
                                    onClick={() =>
                                        replace(index, {
                                            ...question,
                                            options: [...question.options, { id: nextId('option'), label: {} }],
                                        })
                                    }
                                >
                                    {t('conversationModules.question.addOption')}
                                </M3Button>
                            </div>
                        )}

                        {isChoice && (
                            <ToggleRow
                                label={t('conversationModules.question.other')}
                                description={t('conversationModules.question.otherHelp')}
                                checked={question.other ?? false}
                                onCheckedChange={(other) => replace(index, { ...question, other })}
                            />
                        )}
                        {look !== 'hint' && (
                            <ToggleRow
                                label={t('conversationModules.question.required')}
                                checked={question.required}
                                onCheckedChange={(required) => replace(index, { ...question, required })}
                            />
                        )}
                        {askUse && look !== 'hint' && (
                            <AnswerUseSwitches
                                use={answerUseOf(question)}
                                statisticsAllowed={allowsStatistics(question)}
                                onChange={(use) => replace(index, { ...question, use })}
                                testId={`question-${question.id}-use`}
                            />
                        )}
                        {conditions && (
                            <ConditionSection
                                of="question"
                                condition={question.when}
                                sources={sourcesAt(index)}
                                topics={conditions.topics}
                                language={language}
                                onChange={(when) => replace(index, { ...question, when })}
                                id={`${question.id}-condition`}
                                testId={`question-${question.id}-condition`}
                            />
                        )}
                    </section>
                );
            })}

            <div className={styles.addQuestion}>
                <span className={styles.chipsLabel}>{t('journeys.question.add')}</span>
                <div className={styles.looks}>
                    {(['text', 'radio', 'multi', 'hint'] as const).map((option) => (
                        <button
                            key={option}
                            type="button"
                            className={styles.look}
                            onClick={() => onChange([...questions, blankQuestion(option)], 'typed')}
                        >
                            <Add className={styles.lookPlus} aria-hidden />
                            {LOOK_ICONS[option]}
                            {t(`journeys.question.looks.${option}`)}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};
