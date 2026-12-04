import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MODULE_SOURCE_LANGUAGE } from '../../ConversationModules/conversationModule';
import { TEXT_LIMITS } from '../../Journeys/journeyTextLimits';
import { plain } from '../../Journeys/stepText';
import { TranslatableField } from '../../Journeys/TranslatableField';
import { M3Button } from '../../M3Button';
import styles from './tourPreview.module.scss';
import journeyStyles from './journeyPractice.module.scss';

const copy = 'productTour.preview.journeyPractice';
const sampleSteps = ['goals', 'timing'] as const;
type SampleStep = (typeof sampleSteps)[number];

/** An in-memory rehearsal of editing an On board question in a mail advice journey. */
export const JourneyPractice = ({ onSkip }: { onSkip?: () => void }) => {
    const { t } = useTranslation();
    const [stage, setStage] = useState<'choose' | 'edit' | 'preview'>('choose');
    const [step, setStep] = useState<SampleStep>('goals');
    const [drafts, setDrafts] = useState<Partial<Record<SampleStep, string>>>({});
    const answerGroup = useId();
    const headingRef = useRef<HTMLHeadingElement>(null);
    const previousStage = useRef(stage);
    const question = drafts[step] ?? t(`${copy}.${step}.question`);
    const heading = { choose: 'phase', edit: `${step}.step`, preview: 'askerView' }[stage];
    const previewQuestion = plain(question);
    const canPreview = previewQuestion.length > 0 && previewQuestion.length <= TEXT_LIMITS.question;

    useEffect(() => {
        if (previousStage.current === stage) return;
        previousStage.current = stage;
        headingRef.current?.focus();
    }, [stage]);

    return (
        <div className={styles.stack}>
            <div className={styles.tryIt}>
                <h3 ref={headingRef} tabIndex={-1} className={styles.practiceHeading}>
                    {t(`${copy}.${heading}`)}
                </h3>
                {stage === 'choose' && (
                    <>
                        <p className={styles.note}>{t(`${copy}.task`)}</p>
                        <div className={styles.actions}>
                            {sampleSteps.map((candidate) => (
                                <M3Button
                                    key={candidate}
                                    variant="tonal"
                                    onClick={() => {
                                        setStep(candidate);
                                        setStage('edit');
                                    }}
                                >
                                    {t(`${copy}.${candidate}.step`)}
                                </M3Button>
                            ))}
                        </div>
                    </>
                )}
                {stage === 'edit' && (
                    <TranslatableField
                        language={MODULE_SOURCE_LANGUAGE}
                        value={{ [MODULE_SOURCE_LANGUAGE]: question }}
                        machine={false}
                        label={t(`${copy}.questionLabel`)}
                        maxLength={TEXT_LIMITS.question}
                        onChange={(value) => {
                            setDrafts((existing) => ({ ...existing, [step]: value[MODULE_SOURCE_LANGUAGE] ?? '' }));
                        }}
                    />
                )}
                {stage === 'preview' && (
                    <fieldset className={journeyStyles.question}>
                        <legend className="m3-body-large">{previewQuestion}</legend>
                        <ul className={styles.checklist}>
                            {(['first', 'second'] as const).map((answer) => (
                                <li key={answer}>
                                    <input
                                        id={`${answerGroup}-${answer}`}
                                        name={answerGroup}
                                        type="radio"
                                        value={answer}
                                    />
                                    <label htmlFor={`${answerGroup}-${answer}`}>{t(`${copy}.${step}.${answer}`)}</label>
                                </li>
                            ))}
                        </ul>
                    </fieldset>
                )}
            </div>
            <div className={styles.actions}>
                {stage !== 'choose' && (
                    <M3Button variant="outlined" onClick={() => setStage(stage === 'preview' ? 'edit' : 'choose')}>
                        {t(`${copy}.back`)}
                    </M3Button>
                )}
                {stage === 'edit' && (
                    <M3Button variant="filled" disabled={!canPreview} onClick={() => setStage('preview')}>
                        {t(`${copy}.showPreview`)}
                    </M3Button>
                )}
                {onSkip && stage !== 'preview' && (
                    <M3Button variant="text" onClick={onSkip}>
                        {t(`${copy}.skip`)}
                    </M3Button>
                )}
            </div>
        </div>
    );
};
