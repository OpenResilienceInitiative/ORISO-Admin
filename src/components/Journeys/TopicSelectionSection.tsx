import { useTranslation } from 'react-i18next';
import { ToggleRow } from '../ToggleRow';
import { MODULE_SOURCE_LANGUAGE } from '../ConversationModules/conversationModule';
import { ENTRY_TEXTS, asksSeveralTopics, showsTopicIcons, type EntryText, type RegistrationEntry } from './journey';
import { TEXT_LIMITS } from './journeyTextLimits';
import { TranslatableField } from './TranslatableField';
import { translateText, type Translator } from './journeyTranslation';
import { getTranslationErrorKey } from '../Tenants/LegalSettings/utils/translationErrors';
import styles from './styles.module.scss';

interface TopicSelectionSectionProps {
    entry: RegistrationEntry;
    language: string;
    translator?: Translator;
    onChange: (update: (current: RegistrationEntry) => RegistrationEntry) => void;
    onTranslationError: (messageKey: string) => void;
}

const withTopicIcons = (entry: RegistrationEntry): RegistrationEntry => {
    const shown = { ...entry };
    delete shown.topicIcons;
    return shown;
};

/** The two screens show these texts as a step shows its title and description. */
const SHOWN_LIMITS: Record<EntryText, number> = {
    topicsTitle: TEXT_LIMITS.stepTitle,
    topicsDescription: TEXT_LIMITS.stepDescription,
    mainTitle: TEXT_LIMITS.stepTitle,
    mainDescription: TEXT_LIMITS.stepDescription,
};

/**
 * "Themenauswahl" in the step "Thema wählen" (ADR-040): one topic, or several topics and then the
 * most important one, with the questions of both screens, and whether the topics show their pictures.
 * Applies to every Mailberatung journey.
 */
export const TopicSelectionSection = ({
    entry,
    language,
    translator,
    onChange,
    onTranslationError,
}: TopicSelectionSectionProps) => {
    const { t } = useTranslation();
    const multiple = asksSeveralTopics(entry);

    const translate = (key: EntryText) => {
        if (!translator) return undefined;
        return async () => {
            const source = entry[key]?.[MODULE_SOURCE_LANGUAGE];
            if (!source) return;
            try {
                const text = await translateText(translator, source, language);
                onChange((current) => ({ ...current, [key]: { ...current[key], [language]: text } }));
            } catch (error) {
                onTranslationError(getTranslationErrorKey(error));
            }
        };
    };

    return (
        <section
            className={styles.block}
            aria-labelledby="journey-topic-selection-title"
            data-testid="journey-topic-selection"
        >
            <h3 className={styles.blockTitle} id="journey-topic-selection-title">
                {t('journeys.topicSelection.title')}
            </h3>
            <ToggleRow
                label={t('journeys.topicSelection.multiple')}
                checked={multiple}
                onCheckedChange={(on) =>
                    onChange((current) => ({ ...current, topicSelection: on ? 'multiple' : 'single' }))
                }
            />
            <ToggleRow
                label={t('journeys.topicSelection.icons')}
                checked={showsTopicIcons(entry)}
                onCheckedChange={(on) =>
                    onChange((current) => (on ? withTopicIcons(current) : { ...current, topicIcons: 'hide' }))
                }
            />
            <p className={styles.help}>{t('journeys.topicSelection.everyJourney')}</p>
            {multiple &&
                ENTRY_TEXTS.map((key) => (
                    <TranslatableField
                        key={key}
                        label={t(`journeys.topicSelection.field.${key}`)}
                        value={entry[key]}
                        language={language}
                        machine={false}
                        onTranslate={translate(key)}
                        onChange={(next) => onChange((current) => ({ ...current, [key]: next }))}
                        testId={`journey-topic-selection-${key}`}
                        maxLength={SHOWN_LIMITS[key]}
                    />
                ))}
        </section>
    );
};
