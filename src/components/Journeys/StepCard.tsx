import type { DragEvent, KeyboardEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import DragIndicator from '@mui/icons-material/DragIndicator';
import LockOutlined from '@mui/icons-material/LockOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import Add from '@mui/icons-material/Add';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import BadgeOutlined from '@mui/icons-material/BadgeOutlined';
import SearchOutlined from '@mui/icons-material/SearchOutlined';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import AltRoute from '@mui/icons-material/AltRoute';
import { RowMenu } from '../UserTable/RowMenu';
import { M3Tooltip } from '../M3Tooltip';
import {
    canMoveStep,
    canRemoveStep,
    isFirstStep,
    isMustStep,
    isTopicsAddonSkipped,
    type JourneyPhase,
    type JourneyStep,
} from './journey';
import { useRegistrationEntry } from './RegistrationEntryContext';
import { stepSummary, stepTitle } from './stepText';
import { TranslationPill } from './TranslationPill';
import { SearchPill } from './SearchPill';
import type { ProfileView } from './ProfileDialog';
import styles from './styles.module.scss';

export interface StepCardProps {
    step: JourneyStep;
    /** Check-in steps are screens; on board and at arrival each step is one chat message. */
    phase: JourneyPhase;
    /** Funktionszugriff switched this building block off: it stays here and is skipped. */
    skipped?: boolean;
    /** 1-based position in the phase. */
    position: number;
    total: number;
    /** Check-in: the number of the screen the step is on, when it differs from its position. */
    screenNumber?: number;
    /** Check-in: on the screen of the step above. */
    sameScreen?: boolean;
    /** Check-in: the step below is on this step's screen. */
    joinedBelow?: boolean;
    /** Check-in: the first step of the account page ("Registrierung"), the last screen. */
    accountPage?: boolean;
    /** Shown inside the item, above the card (the add-step button above the account page). */
    above?: ReactNode;
    /** Check-in: the toggle that puts the step on the screen of the step above. */
    onToggleSameScreen?: () => void;
    language: string;
    dragging: boolean;
    /** Where the dragged step would land relative to this one. */
    dropLine?: 'before' | 'after';
    onOpen: () => void;
    /** Missing where nothing may follow the step (the account page). */
    onAddBelow?: () => void;
    onMove: (direction: -1 | 1) => void;
    onRemove: () => void;
    /** Opens the block's profile card or its search terms. */
    onOpenProfile?: (view: ProfileView) => void;
    /** The plus line under the card: a new step right below this one. */
    onInsertBelow?: () => void;
    /** Its add-step dialog is open: the plus line stays open. */
    insertActive?: boolean;
    /** "Choose a topic" only: preselect the topic (journeys reached by one-topic links only). */
    topicPreselect?: { on: boolean; allowed: boolean; onToggle: (on: boolean) => void };
    /** The phase belongs to a higher level: the card only opens, nothing changes. */
    readOnly?: boolean;
    /** Whether the rules let the step go one place up or down (not only the list edges). */
    canMoveUp?: boolean;
    canMoveDown?: boolean;
    onTranslate?: () => void;
    /** A translation of this step is running. */
    translating?: boolean;
    onMarkChecked?: (language: string) => void;
    onDragStart: (event: DragEvent<HTMLLIElement>) => void;
    onDragOver: (event: DragEvent<HTMLLIElement>) => void;
    onDragEnd: () => void;
    onDrop: (event: DragEvent<HTMLLIElement>) => void;
}

const preselectLabel = ({ on, allowed }: { on: boolean; allowed: boolean }) => {
    if (on) return 'journeys.topic.unpreselect';
    return allowed ? 'journeys.topic.preselect' : 'journeys.topic.preselectNotAllowed';
};

/**
 * One step of a phase. The handle on the left drags it (arrow keys move it, too); a must step
 * shows a lock there instead. The card opens the step; the menu holds everything else.
 */
export const StepCard = ({
    step,
    phase,
    skipped = false,
    position,
    total,
    screenNumber,
    sameScreen = false,
    joinedBelow = false,
    accountPage = false,
    above,
    onToggleSameScreen,
    language,
    dragging,
    dropLine,
    onOpen,
    onAddBelow,
    onMove,
    onRemove,
    onOpenProfile,
    onInsertBelow,
    insertActive = false,
    topicPreselect,
    readOnly = false,
    canMoveUp = true,
    canMoveDown = true,
    onTranslate,
    translating = false,
    onMarkChecked,
    onDragStart,
    onDragOver,
    onDragEnd,
    onDrop,
}: StepCardProps) => {
    const { t } = useTranslation();
    const entryEditing = useRegistrationEntry();
    const title = stepTitle(step, language, t);
    const summary = stepSummary(step, language, t);
    const must = isMustStep(step);
    const movable = !readOnly && canMoveStep(step);
    const removable = !readOnly && canRemoveStep(step);
    const lockLabel = t(isFirstStep(step) ? 'journeys.step.lockedFirst' : 'journeys.step.locked');
    const linkLabel = t('journeys.step.linkScreen');
    let unit = 'journeys.step.message';
    if (phase === 'departure') unit = sameScreen ? 'journeys.step.sameScreen' : 'journeys.step.screen';
    if (accountPage) unit = 'journeys.accountPage.title';
    let removeLabel = 'journeys.step.removeLocked';
    if (removable) removeLabel = 'journeys.step.remove';
    else if (readOnly) removeLabel = 'journeys.step.removeOfHigherLevel';

    const onHandleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        onMove(event.key === 'ArrowUp' ? -1 : 1);
    };

    const badge = must ? (
        <span className={classNames(styles.chip, styles.chipMust)}>
            <LockOutlined aria-hidden />
            {t('journeys.kind.must')}
        </span>
    ) : (
        <span className={classNames(styles.chip, { [styles.chipCore]: step.kind === 'core' })}>
            {t(`journeys.kind.${step.kind}`)}
        </span>
    );

    return (
        <li
            className={classNames(styles.stepItem, { [styles.stepItemJoined]: sameScreen })}
            draggable={movable}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDragEnd={onDragEnd}
            onDrop={onDrop}
            data-testid={`journey-step-${step.core ?? step.addon ?? step.id}`}
        >
            {above}
            {dropLine && (
                <span
                    className={classNames(styles.dropLine, { [styles.dropLineAfter]: dropLine === 'after' })}
                    aria-hidden
                />
            )}
            {onToggleSameScreen && (
                <M3Tooltip text={linkLabel} nameOnly portal className={styles.screenLinkCell}>
                    <button
                        type="button"
                        className={styles.screenLink}
                        aria-label={linkLabel}
                        aria-pressed={sameScreen}
                        onClick={onToggleSameScreen}
                        data-testid="journey-step-same-screen"
                    >
                        <LinkOutlined aria-hidden />
                    </button>
                </M3Tooltip>
            )}
            <span className={classNames(styles.stepLabel, { [styles.stepLabelJoined]: sameScreen })}>
                {t('journeys.step.number', { number: screenNumber ?? position })}
                {' · '}
                {t(unit)}
            </span>
            {movable ? (
                <button
                    type="button"
                    className={styles.handle}
                    aria-label={t('journeys.step.handle', { name: title })}
                    aria-roledescription={t('journeys.step.handleRole')}
                    title={t('journeys.step.handleHint')}
                    onKeyDown={onHandleKeyDown}
                >
                    <DragIndicator aria-hidden />
                </button>
            ) : (
                <span className={styles.lock} role="img" aria-label={lockLabel} title={lockLabel}>
                    <LockOutlined aria-hidden />
                </span>
            )}
            <div
                className={classNames(styles.step, {
                    [styles.stepMust]: must,
                    [styles.stepDragging]: dragging,
                    [styles.stepJoinedAbove]: sameScreen,
                    [styles.stepJoinedBelow]: joinedBelow,
                })}
            >
                <div className={styles.stepTop}>
                    <span className={styles.chips}>
                        <TranslationPill
                            step={step}
                            onTranslate={onTranslate}
                            busy={translating}
                            onMarkChecked={readOnly ? undefined : onMarkChecked}
                        />
                        <SearchPill profile={step.profile} onOpen={onOpenProfile && (() => onOpenProfile('terms'))} />
                    </span>
                    <span className={styles.chips}>
                        {topicPreselect?.on && (
                            <span className={styles.chip}>
                                <LinkOutlined aria-hidden />
                                {t('journeys.topic.preselected')}
                            </span>
                        )}
                        {step.when && (
                            <span
                                className={styles.chip}
                                title={t('journeys.condition.badgeHint')}
                                data-testid="journey-step-condition-badge"
                            >
                                <AltRoute aria-hidden />
                                {t('journeys.condition.badge')}
                            </span>
                        )}
                        {isTopicsAddonSkipped(step, entryEditing?.entry) && (
                            <span
                                className={classNames(styles.chip, styles.chipUsed)}
                                data-testid="journey-step-topics-skipped"
                            >
                                {t('journeys.topicSelection.addonSkippedChip')}
                            </span>
                        )}
                        {skipped && (
                            <span className={classNames(styles.chip, styles.chipUsed)}>
                                {t('journeys.permission.skipped')}
                            </span>
                        )}
                        {badge}
                    </span>
                </div>
                <div className={styles.stepMain}>
                    <button type="button" className={styles.stepOpen} onClick={onOpen}>
                        <span className={styles.stepTitle}>{title}</span>
                        {summary && <span className={styles.stepDescription}>{summary}</span>}
                    </button>
                    <RowMenu
                        ariaLabel={t('journeys.step.menu', { name: title })}
                        items={[
                            ...(topicPreselect
                                ? [
                                      {
                                          key: 'preselect',
                                          label: t(preselectLabel(topicPreselect)),
                                          icon: <LinkOutlined />,
                                          disabled: !topicPreselect.on && !topicPreselect.allowed,
                                          onSelect: () => topicPreselect.onToggle(!topicPreselect.on),
                                      },
                                  ]
                                : []),
                            {
                                key: 'settings',
                                label: t('journeys.step.settings'),
                                icon: <SettingsOutlined />,
                                onSelect: onOpen,
                            },
                            ...(onOpenProfile
                                ? [
                                      {
                                          key: 'profile',
                                          label: t('journeys.profileDialog.open'),
                                          icon: <BadgeOutlined />,
                                          onSelect: () => onOpenProfile('card'),
                                      },
                                      {
                                          key: 'search',
                                          label: t('journeys.keywordsDialog.open'),
                                          icon: <SearchOutlined />,
                                          onSelect: () => onOpenProfile('terms'),
                                      },
                                  ]
                                : []),
                            ...(readOnly || !onAddBelow
                                ? []
                                : [
                                      {
                                          key: 'add',
                                          label: t('journeys.step.addBelow'),
                                          icon: <Add />,
                                          onSelect: onAddBelow,
                                      },
                                  ]),
                            {
                                key: 'up',
                                label: t('journeys.step.moveUp'),
                                icon: <ArrowUpward />,
                                disabled: !movable || position === 1 || !canMoveUp,
                                onSelect: () => onMove(-1),
                            },
                            {
                                key: 'down',
                                label: t('journeys.step.moveDown'),
                                icon: <ArrowDownward />,
                                disabled: !movable || position === total || !canMoveDown,
                                onSelect: () => onMove(1),
                            },
                            {
                                key: 'remove',
                                label: t(removeLabel),
                                icon: <DeleteOutline />,
                                tone: 'error',
                                disabled: !removable,
                                onSelect: onRemove,
                            },
                        ]}
                    />
                </div>
            </div>
            {onInsertBelow && (
                <button
                    type="button"
                    className={classNames(styles.insertLine, {
                        [styles.insertLineActive]: insertActive,
                        [styles.insertLineJoined]: joinedBelow,
                    })}
                    aria-expanded={insertActive}
                    aria-label={t('journeys.insert.after', { name: title })}
                    title={t('journeys.insert.after', { name: title })}
                    onClick={onInsertBelow}
                >
                    <span className={styles.insertPlus} aria-hidden>
                        <Add />
                    </span>
                </button>
            )}
        </li>
    );
};
