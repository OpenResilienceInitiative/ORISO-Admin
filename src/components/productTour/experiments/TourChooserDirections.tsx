import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import ReplayIcon from '@mui/icons-material/Replay';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import GavelOutlinedIcon from '@mui/icons-material/GavelOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import { M3Button } from '../../M3Button';
import { Modal } from '../../Modal';
import { summarizeTourProgress, type groupAdminTours } from '../tourLauncherGroups';
import type { TourDefinition, TourStatus } from '../types';
import { describeTour, recommendTour, type TourFacts } from './tourChooserModel';
import styles from './tourChooserDirections.module.scss';

type Groups = ReturnType<typeof groupAdminTours>;
type Entry = Groups[number]['tours'][number];

const themeIcons = {
    orientation: ExploreOutlinedIcon,
    accounts: GroupOutlinedIcon,
    legal: GavelOutlinedIcon,
    settings: SettingsOutlinedIcon,
    agencies: BusinessOutlinedIcon,
};

const actionLabel: Record<TourStatus, string> = {
    not_started: 'Starten',
    in_progress: 'Fortsetzen',
    completed: 'Wiederholen',
    skipped: 'Starten',
};

const Bar = ({ value, max }: { value: number; max: number }) => (
    <span className={styles.bar} aria-hidden="true">
        <span style={{ inlineSize: `${max ? (value / max) * 100 : 0}%` }} />
    </span>
);

const StatusIcon = ({ status }: { status: TourStatus }) =>
    status === 'completed' ? (
        <CheckCircleIcon className={styles.statusDone} aria-hidden="true" />
    ) : status === 'in_progress' ? (
        <span className={styles.statusRing} aria-hidden="true" />
    ) : (
        <RadioButtonUncheckedIcon className={styles.statusOpen} aria-hidden="true" />
    );

const Meta = ({ facts, status }: { facts: TourFacts; status: TourStatus }) => {
    const { t } = useTranslation();
    return (
        <span className={styles.meta}>
            <span>
                <ScheduleOutlinedIcon aria-hidden="true" /> ca. {facts.minutes} Min.
            </span>
            <span>
                {status === 'completed'
                    ? `Alle ${facts.totalSteps} Schritte erledigt`
                    : `${facts.doneSteps} von ${facts.totalSteps} Schritten`}
            </span>
            {facts.nextStepTitleKey && (
                <span className={styles.next}>
                    {status === 'in_progress' ? 'Weiter mit' : 'Beginnt mit'}: {t(facts.nextStepTitleKey)}
                </span>
            )}
        </span>
    );
};

const StepList = ({ facts }: { facts: TourFacts }) => {
    const { t } = useTranslation();
    return (
        <ol className={styles.steps}>
            {facts.steps.map((step) => (
                <li key={step.id} data-state={step.state}>
                    {step.state === 'done' ? (
                        <CheckCircleIcon aria-hidden="true" />
                    ) : (
                        <RadioButtonUncheckedIcon aria-hidden="true" />
                    )}
                    <span>{t(step.titleKey)}</span>
                    {step.state === 'next' && <em>als Nächstes</em>}
                </li>
            ))}
        </ol>
    );
};

const actionIcon = (status: TourStatus) => (status === 'completed' ? <ReplayIcon /> : <PlayArrowOutlinedIcon />);

const Summary = ({ groups }: { groups: Groups }) => {
    const summary = summarizeTourProgress(groups);
    return (
        <div className={styles.summary}>
            <span className={styles.summaryText}>
                <strong>
                    {summary.completedTours} von {summary.totalTours} Rundgängen abgeschlossen
                </strong>
                <span>
                    {summary.completedSteps} von {summary.totalSteps} Schritten
                </span>
            </span>
            <Bar value={summary.completedSteps} max={summary.totalSteps} />
        </div>
    );
};

const Recommended = ({ entry, compact = false }: { entry: Entry; compact?: boolean }) => {
    const { t } = useTranslation();
    const facts = describeTour(entry.tour, entry.status, entry.resumeStepId);
    return (
        <section className={styles.recommended} data-compact={compact || undefined}>
            <span className={styles.chip}>
                {entry.status === 'in_progress' ? 'Hier weitermachen' : 'Hier anfangen'}
            </span>
            <h3>{t(entry.tour.titleKey)}</h3>
            <p>{t(entry.tour.summaryKey)}</p>
            <Meta facts={facts} status={entry.status} />
            <Bar value={facts.doneSteps} max={facts.totalSteps} />
            <M3Button variant="filled" icon={<PlayArrowOutlinedIcon />}>
                {actionLabel[entry.status]}
            </M3Button>
        </section>
    );
};

const Frame = ({
    open,
    width,
    children,
    container,
}: {
    open: boolean;
    width: number;
    children: ReactNode;
    container?: string;
}) => (
    <Modal
        open={open}
        title="Rundgänge"
        description="Kurze geführte Touren durch die Verwaltung. Sie können jederzeit abbrechen und später weitermachen."
        descriptionFullWidth
        onClose={() => undefined}
        width={width}
        scrollableBody
        className={styles.dialog}
        footer={
            <div className={styles.footer}>
                <M3Button icon={<TuneOutlinedIcon />}>Rundgänge verwalten</M3Button>
            </div>
        }
    >
        <div className={container}>{children}</div>
    </Modal>
);

/** A — one checklist: recommendation on top, every tour as a rich row, steps on demand. */
export const DirectionList = ({ groups, open = true }: { groups: Groups; open?: boolean }) => {
    const { t } = useTranslation();
    const all = groups.flatMap(({ tours }) => tours);
    const recommended = recommendTour(all);
    const [expanded, setExpanded] = useState<string | undefined>(recommended?.tour.id);
    return (
        <Frame open={open} width={960}>
            <Summary groups={groups} />
            {recommended && <Recommended entry={recommended} />}
            {groups.map((group) => {
                const Icon = themeIcons[group.id];
                return (
                    <section key={group.id} className={styles.group}>
                        <h3 className={styles.groupTitle}>
                            <Icon aria-hidden="true" />
                            {t(group.titleKey)}
                            <span>
                                {group.completed} von {group.tours.length}
                            </span>
                        </h3>
                        <ul className={styles.rows}>
                            {group.tours.map((entry) => {
                                const facts = describeTour(entry.tour, entry.status, entry.resumeStepId);
                                const isOpen = expanded === entry.tour.id;
                                return (
                                    <li key={entry.tour.id} className={styles.row} data-status={entry.status}>
                                        <StatusIcon status={entry.status} />
                                        <div className={styles.rowText}>
                                            <span className={styles.rowTitle}>{t(entry.tour.titleKey)}</span>
                                            <span className={styles.rowSummary}>{t(entry.tour.summaryKey)}</span>
                                            <Meta facts={facts} status={entry.status} />
                                            {entry.status === 'in_progress' && (
                                                <Bar value={facts.doneSteps} max={facts.totalSteps} />
                                            )}
                                            {isOpen && <StepList facts={facts} />}
                                        </div>
                                        <div className={styles.rowActions}>
                                            <M3Button
                                                variant={entry.status === 'completed' ? 'text' : 'outlined'}
                                                icon={actionIcon(entry.status)}
                                            >
                                                {actionLabel[entry.status]}
                                            </M3Button>
                                            <M3Button
                                                icon={isOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                                                onClick={() => setExpanded(isOpen ? undefined : entry.tour.id)}
                                            >
                                                Schritte
                                            </M3Button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                );
            })}
        </Frame>
    );
};

/** B — board: one column per theme, a card per tour. */
export const DirectionBoard = ({ groups, open = true }: { groups: Groups; open?: boolean }) => {
    const { t } = useTranslation();
    const recommended = recommendTour(groups.flatMap(({ tours }) => tours));
    return (
        <Frame open={open} width={1240}>
            <Summary groups={groups} />
            <div className={styles.board}>
                {groups.map((group) => {
                    const Icon = themeIcons[group.id];
                    return (
                        <section key={group.id} className={styles.column}>
                            <h3 className={styles.groupTitle}>
                                <Icon aria-hidden="true" />
                                {t(group.titleKey)}
                                <span>
                                    {group.completed}/{group.tours.length}
                                </span>
                            </h3>
                            {group.tours.map((entry) => {
                                const facts = describeTour(entry.tour, entry.status, entry.resumeStepId);
                                const isRecommended = entry === recommended;
                                return (
                                    <article
                                        key={entry.tour.id}
                                        className={styles.card}
                                        data-status={entry.status}
                                        data-recommended={isRecommended || undefined}
                                    >
                                        {isRecommended && <span className={styles.chip}>Hier weitermachen</span>}
                                        <span className={styles.cardHead}>
                                            <StatusIcon status={entry.status} />
                                            <span className={styles.rowTitle}>{t(entry.tour.titleKey)}</span>
                                        </span>
                                        <span className={styles.rowSummary}>{t(entry.tour.summaryKey)}</span>
                                        <Meta facts={facts} status={entry.status} />
                                        <Bar value={facts.doneSteps} max={facts.totalSteps} />
                                        <M3Button
                                            variant={isRecommended ? 'filled' : 'outlined'}
                                            icon={actionIcon(entry.status)}
                                        >
                                            {actionLabel[entry.status]}
                                        </M3Button>
                                    </article>
                                );
                            })}
                        </section>
                    );
                })}
            </div>
        </Frame>
    );
};

/** C — themes on the left, the chosen theme's tours with their steps on the right. */
export const DirectionHybrid = ({ groups, open = true }: { groups: Groups; open?: boolean }) => {
    const { t } = useTranslation();
    const all = groups.flatMap(({ tours }) => tours);
    const recommended = recommendTour(all);
    const initialGroup = groups.find(({ tours }) => tours.some((entry) => entry === recommended)) ?? groups[0];
    const [groupId, setGroupId] = useState(initialGroup?.id);
    const active = groups.find(({ id }) => id === groupId) ?? groups[0];
    return (
        <Frame open={open} width={1120} container={styles.hybrid}>
            <nav className={styles.rail} aria-label="Themen">
                <Summary groups={groups} />
                <ul>
                    {groups.map((group) => {
                        const Icon = themeIcons[group.id];
                        return (
                            <li key={group.id}>
                                <button
                                    type="button"
                                    aria-current={group.id === active?.id || undefined}
                                    onClick={() => setGroupId(group.id)}
                                >
                                    <Icon aria-hidden="true" />
                                    <span>{t(group.titleKey)}</span>
                                    <span className={styles.count}>
                                        {group.completed}/{group.tours.length}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </nav>
            <div className={styles.pane}>
                {recommended && active?.tours.includes(recommended) && <Recommended entry={recommended} compact />}
                <ul className={styles.rows}>
                    {active?.tours
                        .filter((entry) => entry !== recommended)
                        .map((entry) => {
                            const facts = describeTour(entry.tour, entry.status, entry.resumeStepId);
                            return (
                                <li key={entry.tour.id} className={styles.row} data-status={entry.status}>
                                    <StatusIcon status={entry.status} />
                                    <div className={styles.rowText}>
                                        <span className={styles.rowTitle}>{t(entry.tour.titleKey)}</span>
                                        <span className={styles.rowSummary}>{t(entry.tour.summaryKey)}</span>
                                        <Meta facts={facts} status={entry.status} />
                                    </div>
                                    <div className={styles.rowActions}>
                                        <M3Button
                                            variant={entry.status === 'completed' ? 'text' : 'outlined'}
                                            icon={actionIcon(entry.status)}
                                        >
                                            {actionLabel[entry.status]}
                                        </M3Button>
                                    </div>
                                </li>
                            );
                        })}
                </ul>
                {recommended && active?.tours.includes(recommended) && (
                    <details open className={styles.stepDetails}>
                        <summary>Schritte von „{t(recommended.tour.titleKey)}“</summary>
                        <StepList
                            facts={describeTour(recommended.tour, recommended.status, recommended.resumeStepId)}
                        />
                    </details>
                )}
            </div>
        </Frame>
    );
};

export type { TourDefinition };
