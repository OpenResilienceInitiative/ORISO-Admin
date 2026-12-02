import { useTranslation } from 'react-i18next';
import { ToggleRow } from '../ToggleRow';
import type { AnswerUse } from './journey';
import styles from './styles.module.scss';

interface AnswerUseSwitchesProps {
    use: AnswerUse;
    /** Free text never goes into the statistics. */
    statisticsAllowed?: boolean;
    onChange: (use: AnswerUse) => void;
    testId?: string;
}

/**
 * What an answer is used for (ADR-040 decision 5): for the counsellor, for the anonymous
 * statistics, both, or neither, when it only steers the check-in and the matching.
 */
export const AnswerUseSwitches = ({ use, statisticsAllowed = true, onChange, testId }: AnswerUseSwitchesProps) => {
    const { t } = useTranslation();
    const statistics = statisticsAllowed && use.statistics;
    return (
        <div className={styles.answerUse} data-testid={testId}>
            <ToggleRow
                label={t('journeys.answerUse.counsellor')}
                description={t('journeys.answerUse.counsellorHelp')}
                checked={use.counsellor}
                onCheckedChange={(counsellor) => onChange({ ...use, counsellor })}
            />
            <ToggleRow
                label={t('journeys.answerUse.statistics')}
                description={t(
                    statisticsAllowed ? 'journeys.answerUse.statisticsHelp' : 'journeys.answerUse.noStatisticsForText',
                )}
                checked={statistics}
                switchDisabled={!statisticsAllowed}
                onCheckedChange={(next) => onChange({ ...use, statistics: next })}
            />
            {!use.counsellor && !statistics && (
                <p className={styles.help} data-testid="journey-answer-use-matching-only">
                    {t('journeys.answerUse.matchingOnly')}
                </p>
            )}
        </div>
    );
};
