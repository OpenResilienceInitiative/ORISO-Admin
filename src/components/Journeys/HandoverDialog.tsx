import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import Add from '@mui/icons-material/Add';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import CelebrationOutlined from '@mui/icons-material/CelebrationOutlined';
import { Modal } from '../Modal';
import { M3Button } from '../M3Button';
import { M3Select } from '../M3Select';
import { IconButton } from '../IconButton';
import { MODULE_LANGUAGES, MODULE_SOURCE_LANGUAGE, type LangMap } from '../ConversationModules/conversationModule';
import {
    DEFAULT_HANDOVER,
    HANDOVER_ARTWORKS,
    HANDOVER_LIMITS,
    hasText,
    moveItem,
    nextCardId,
    setHandover,
    type HandoverArtwork,
    type HandoverCard,
    type Journey,
    type JourneyHandover,
    type LanguageState,
} from './journey';
import { handoverProblem } from './journeyEditing';
import { LanguageRadioGroup, STATE_MARK } from './LanguageTabs';
import { TranslatableField } from './TranslatableField';
import { useDiscardGuard } from './useDiscardGuard';
import styles from './styles.module.scss';

const NO_PICTURE = 'none';

const popupContainer = (node: HTMLElement) => node.parentElement ?? document.body;

/** The platform's words in this language; the shipped ones exist in German and English. */
const defaultIn = (text: LangMap | undefined, language: string) =>
    text?.[language] ?? text?.[language.startsWith('de') ? 'de' : 'en'] ?? '';

/** The texts this journey sets itself; the others show the platform's. */
const ownTexts = (handover: JourneyHandover | undefined): LangMap[] =>
    [
        handover?.headline,
        handover?.subline,
        handover?.cta,
        ...(handover?.cards ?? []).flatMap((card) => [card.title, card.text]),
    ].filter((text): text is LangMap => !!text && hasText(text[MODULE_SOURCE_LANGUAGE]));

const stateOf = (written: LangMap[], language: string): LanguageState | undefined => {
    if (written.length === 0) return undefined;
    if (language === MODULE_SOURCE_LANGUAGE) return 'source';
    return written.every((text) => hasText(text[language])) ? 'checked' : 'missing';
};

/** A screen after the registration of its own, or the platform's, for the tile. */
export const handoverSummary = (handover: JourneyHandover | null | undefined) => ({
    own: !!handover,
    cards: handover?.cards?.length ?? DEFAULT_HANDOVER.cards.length,
});

interface HandoverDialogProps {
    journey: Journey;
    onApply: (handover: JourneyHandover | undefined) => void;
    onClose: () => void;
}

/**
 * "Nach der Registrierung" (ADR-040 C): the headline, the line under it, the button and the cards
 * a person sees once the account exists. Every empty field shows the platform's text, as its
 * placeholder says; "Standard wiederherstellen" brings the platform's screen back as a whole.
 */
export const HandoverDialog = ({ journey, onApply, onClose }: HandoverDialogProps) => {
    const { t } = useTranslation();
    const initial = journey.handover ?? undefined;
    const [draft, setDraft] = useState<JourneyHandover | undefined>(initial);
    const guard = useDiscardGuard(draft, initial, onClose);
    const [language, setLanguage] = useState<string>(MODULE_SOURCE_LANGUAGE);
    const cards = draft?.cards;
    const problem = handoverProblem(setHandover(journey, draft));
    const written = ownTexts(draft);

    const change = (patch: Partial<JourneyHandover>) => setDraft((current) => ({ ...current, ...patch }));
    const setCards = (next: HandoverCard[] | undefined) => change({ cards: next });
    const setCard = (index: number, patch: Partial<HandoverCard>) =>
        setCards(cards?.map((card, i) => (i === index ? { ...card, ...patch } : card)));

    /** The original if the journey has one, else the platform's words in this language. */
    const placeholderOf = (own: LangMap | undefined, fallback: LangMap | undefined) =>
        language !== MODULE_SOURCE_LANGUAGE && hasText(own?.[MODULE_SOURCE_LANGUAGE])
            ? own?.[MODULE_SOURCE_LANGUAGE]
            : defaultIn(fallback, language);

    const field = (key: 'headline' | 'subline' | 'cta') => (
        <TranslatableField
            label={t(`journeys.handover.${key}`)}
            value={draft?.[key]}
            language={language}
            machine={false}
            placeholder={placeholderOf(draft?.[key], DEFAULT_HANDOVER[key])}
            onChange={(next) => change({ [key]: next })}
            maxLength={HANDOVER_LIMITS.text}
            testId={`journey-handover-${key}`}
        />
    );

    return (
        <Modal
            icon={<CelebrationOutlined />}
            title={t('journeys.handover.title')}
            description={t('journeys.handover.description')}
            descriptionFullWidth
            width={720}
            zIndex={1200}
            footer={
                <div className={styles.footer}>
                    <M3Button variant="text" disabled={!draft} onClick={() => setDraft(undefined)}>
                        {t('journeys.handover.reset')}
                    </M3Button>
                    <span className={styles.footerGap} />
                    <M3Button variant="text" onClick={onClose}>
                        {t('journeys.action.cancel')}
                    </M3Button>
                    <M3Button variant="filled" disabled={problem !== undefined} onClick={() => onApply(draft)}>
                        {t('journeys.action.apply')}
                    </M3Button>
                </div>
            }
            onClose={onClose}
            onDismiss={guard.onDismiss}
            wrapperTestId="journey-handover-dialog"
            scrollableBody
        >
            <div className={styles.dialogBody}>
                {guard.confirm}
                <div className={styles.toolbar}>
                    <LanguageRadioGroup
                        label={t('journeys.translation.editIn')}
                        value={language}
                        onChange={setLanguage}
                        options={MODULE_LANGUAGES.map((code) => {
                            const state = stateOf(written, code);
                            return {
                                language: code,
                                state: t(state ? `journeys.translation.state.${state}` : 'journeys.handover.standard'),
                                mark: state ? STATE_MARK[state] : null,
                                className: state ? styles[`languageTab_${state}`] : undefined,
                            };
                        })}
                    />
                </div>
                <p className={styles.help}>{t('journeys.handover.placeholderHint')}</p>

                {field('headline')}
                {field('subline')}

                <section className={styles.block} aria-labelledby="journey-handover-cards-title">
                    <div className={styles.blockHeader}>
                        <h3 className={styles.blockTitle} id="journey-handover-cards-title">
                            {t('journeys.handover.cards')}
                        </h3>
                        {cards && (
                            <M3Button variant="text" onClick={() => setCards(undefined)}>
                                {t('journeys.handover.cardsStandard')}
                            </M3Button>
                        )}
                    </div>
                    {!cards && (
                        <>
                            <p className={styles.help}>{t('journeys.handover.cardsDefault')}</p>
                            <ol className={styles.handoverDefaultCards}>
                                {DEFAULT_HANDOVER.cards.map((card) => (
                                    <li key={card.id}>{defaultIn(card.title, language)}</li>
                                ))}
                            </ol>
                            <div>
                                <M3Button
                                    variant="outlined"
                                    onClick={() => setCards(structuredClone(DEFAULT_HANDOVER.cards))}
                                >
                                    {t('journeys.handover.customiseCards')}
                                </M3Button>
                            </div>
                        </>
                    )}
                    {cards?.map((card, index) => (
                        <section
                            key={card.id}
                            className={classNames(styles.block, styles.handoverCard)}
                            aria-labelledby={`${card.id}-heading`}
                            data-testid={`journey-handover-card-${index + 1}`}
                        >
                            <div className={styles.blockHeader}>
                                <h4 className={styles.blockTitle} id={`${card.id}-heading`}>
                                    {t('journeys.handover.card', { number: index + 1 })}
                                </h4>
                                <span className={styles.rowActions}>
                                    <IconButton
                                        icon={<ArrowUpward />}
                                        size={32}
                                        ariaLabel={t('journeys.handover.cardUp', { number: index + 1 })}
                                        disabled={index === 0}
                                        onClick={() => setCards(moveItem(cards, index, -1))}
                                    />
                                    <IconButton
                                        icon={<ArrowDownward />}
                                        size={32}
                                        ariaLabel={t('journeys.handover.cardDown', { number: index + 1 })}
                                        disabled={index === cards.length - 1}
                                        onClick={() => setCards(moveItem(cards, index, 1))}
                                    />
                                    <IconButton
                                        icon={<DeleteOutline />}
                                        size={32}
                                        ariaLabel={t('journeys.handover.removeCard', { number: index + 1 })}
                                        disabled={cards.length <= 1}
                                        onClick={() => setCards(cards.filter((_, i) => i !== index))}
                                    />
                                </span>
                            </div>
                            <TranslatableField
                                label={t('journeys.handover.cardTitle')}
                                value={card.title}
                                language={language}
                                machine={false}
                                onChange={(title) => setCard(index, { title })}
                                maxLength={HANDOVER_LIMITS.text}
                            />
                            <TranslatableField
                                label={t('journeys.handover.cardText')}
                                value={card.text}
                                language={language}
                                machine={false}
                                onChange={(text) => setCard(index, { text })}
                                maxLength={HANDOVER_LIMITS.text}
                            />
                            <M3Select<string>
                                aria-label={t('journeys.handover.artwork', { number: index + 1 })}
                                value={card.artwork ?? NO_PICTURE}
                                options={[
                                    { value: NO_PICTURE, label: t('journeys.handover.artwork.none') },
                                    ...HANDOVER_ARTWORKS.map((artwork) => ({
                                        value: artwork,
                                        label: t(`journeys.handover.artwork.${artwork}`),
                                    })),
                                ]}
                                onChange={(value: string) =>
                                    setCard(index, {
                                        artwork: value === NO_PICTURE ? undefined : (value as HandoverArtwork),
                                    })
                                }
                                getPopupContainer={popupContainer}
                            />
                        </section>
                    ))}
                    {cards && (
                        <div>
                            <M3Button
                                variant="text"
                                icon={<Add />}
                                disabled={cards.length >= HANDOVER_LIMITS.cards}
                                onClick={() => setCards([...cards, { id: nextCardId(), title: {} }])}
                            >
                                {t('journeys.handover.addCard')}
                            </M3Button>
                        </div>
                    )}
                </section>

                {field('cta')}

                {problem && (
                    <p className={styles.help} role="status" data-testid="journey-handover-problem">
                        {t(`journeys.problem.${problem}`)}
                    </p>
                )}
            </div>
        </Modal>
    );
};
