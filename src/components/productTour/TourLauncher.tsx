import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import ArrowBackOutlinedIcon from '@mui/icons-material/ArrowBackOutlined';
import ArrowForwardOutlinedIcon from '@mui/icons-material/ArrowForwardOutlined';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import GavelOutlinedIcon from '@mui/icons-material/GavelOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import QuestionMarkIcon from '@mui/icons-material/QuestionMark';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import ReplayIcon from '@mui/icons-material/Replay';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import routePathNames from '../../appConfig';
import { resolveVisibleLinksTabs } from '../../constants/linksAccess';
import { useAppConfigContext } from '../../context/useAppConfig';
import { useUserRoles } from '../../hooks/useUserRoles.hook';
import { IconButton } from '../IconButton';
import { M3Button } from '../M3Button';
import { Modal } from '../Modal';
import { adminTours, isAdminTourAvailable } from './tourDefinitions';
import { toursForAudience, useTourAudience } from './tourAudience';
import { tourLaunchStore, useTourLaunchState } from './tourLaunchStore';
import { groupAdminTours, summarizeTourProgress, type TourThemeId } from './tourLauncherGroups';
import { describeTour, pickActiveTour, recommendTour } from './tourLauncherFacts';
import { useTourLauncherVisible } from './tourLauncherPreference';
import { shouldShowTourLauncher } from './tourLauncherVisibility';
import { useAdminTourProgress } from './useAdminTourProgress';
import { useMobileNavInset } from './useMobileNavInset';
import type { TourDefinition, TourStatus } from './types';
import styles from './tourLauncher.module.scss';

const themeIcons = {
    orientation: ExploreOutlinedIcon,
    accounts: GroupOutlinedIcon,
    legal: GavelOutlinedIcon,
    settings: SettingsOutlinedIcon,
    agencies: BusinessOutlinedIcon,
};

const tourActionKey: Record<TourStatus, string> = {
    not_started: 'productTour.launcher.start',
    in_progress: 'productTour.launcher.restart',
    completed: 'productTour.launcher.restart',
    skipped: 'productTour.launcher.restart',
};

const tourActionLabel = (status: TourStatus, hasProgress: boolean, resumeStepId?: string) => {
    if (!hasProgress) return 'productTour.launcher.progress.startFromBeginning';
    return resumeStepId ? 'productTour.overview.action.continue' : tourActionKey[status];
};

const StatusIcon = ({ status }: { status: TourStatus }) => {
    if (status === 'completed') return <CheckCircleIcon className={styles.statusDone} aria-hidden="true" />;
    if (status === 'in_progress') return <span className={styles.statusRing} aria-hidden="true" />;
    return <RadioButtonUncheckedIcon className={styles.statusOpen} aria-hidden="true" />;
};

const Bar = ({ value, max }: { value: number; max: number }) => (
    <span className={styles.bar} aria-hidden="true">
        <span style={{ inlineSize: `${max ? (value / max) * 100 : 0}%` }} />
    </span>
);

/** Prev/next buttons for a board wider than the dialog; an arrow at the edge is disabled, never hidden. */
const useBoardScroll = (enabled: boolean) => {
    const board = useRef<HTMLDivElement>(null);
    const [scroll, setScroll] = useState({ overflow: false, atStart: true, atEnd: true });
    const measure = useCallback(() => {
        const element = board.current;
        if (!element) return;
        const max = element.scrollWidth - element.clientWidth;
        const next = { overflow: max > 1, atStart: element.scrollLeft <= 1, atEnd: element.scrollLeft >= max - 1 };
        setScroll((old) =>
            old.overflow === next.overflow && old.atStart === next.atStart && old.atEnd === next.atEnd ? old : next,
        );
    }, []);
    useEffect(() => {
        const element = board.current;
        if (!enabled || !element) return undefined;
        const frame = window.requestAnimationFrame(measure);
        const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
        observer?.observe(element);
        return () => {
            window.cancelAnimationFrame(frame);
            observer?.disconnect();
        };
    }, [enabled, measure]);
    const move = (direction: 1 | -1) => {
        const element = board.current;
        const column = element?.querySelector<HTMLElement>('[data-tour-column]');
        const stride = column ? column.getBoundingClientRect().width : (element?.clientWidth ?? 0) * 0.8;
        element?.scrollBy({ left: direction * stride, behavior: 'smooth' });
    };
    return { board, scroll, measure, move };
};

export interface TourLauncherProps {
    tours?: TourDefinition[];
}

export const TourLauncher = ({ tours = adminTours }: TourLauncherProps) => {
    const { t, i18n } = useTranslation();
    const { settings } = useAppConfigContext();
    const { hasRole, isStatisticsReader, isSuperAdmin, isTenantScopedAdmin } = useUserRoles();
    const hasJourneySettingsScope = isSuperAdmin || isTenantScopedAdmin;
    const hasCounsellorLinksAccess = resolveVisibleLinksTabs({ isSuperAdmin, hasRole }).includes('counsellor');
    const audience = useTourAudience();
    const { request, progressRevision } = useTourLaunchState();
    const [userSwitchOn] = useTourLauncherVisible();
    const nextOpening = useRef(0);
    const [opening, setOpening] = useState<number | null>(null);
    const open = opening !== null;
    const [chosen, setChosen] = useState<Partial<Record<TourThemeId, string>>>({});
    const [focusTour, setFocusTour] = useState<string | null>(null);
    const columnHeadings = useRef(new Map<TourThemeId, HTMLHeadingElement>());
    const cardHeadings = useRef(new Map<string, HTMLHeadingElement>());
    const dialogBodyId = useId();

    const available = useMemo(
        () =>
            isStatisticsReader
                ? []
                : toursForAudience(tours, audience).filter((tour) =>
                      isAdminTourAvailable(tour, hasJourneySettingsScope, undefined, hasCounsellorLinksAccess),
                  ),
        [audience, hasCounsellorLinksAccess, hasJourneySettingsScope, isStatisticsReader, tours],
    );
    const visible = shouldShowTourLauncher({
        centralToursEnabled: settings?.enableWalkthrough,
        userSwitchOn,
        tourRunning: request !== null,
        availableTourCount: available.length,
    });
    const {
        progress,
        status: progressStatus,
        retry,
    } = useAdminTourProgress(progressRevision, visible ? opening : null);
    const hasProgress = progressStatus === 'loaded';
    const groups = useMemo(() => groupAdminTours(available, progress), [available, progress]);
    const summary = useMemo(() => summarizeTourProgress(groups), [groups]);
    const recommended = hasProgress ? recommendTour(groups.flatMap((group) => group.tours)) : undefined;
    const navInset = useMobileNavInset(visible);
    const { board, scroll, measure, move } = useBoardScroll(open && progressStatus !== 'loading');

    useEffect(() => {
        if (!visible) setOpening(null);
    }, [visible]);

    useEffect(() => {
        if (focusTour) cardHeadings.current.get(focusTour)?.focus();
    }, [focusTour]);

    if (!visible) return null;

    const style: (CSSProperties & { '--tour-launcher-nav-inset': string }) | undefined =
        navInset > 0 ? { '--tour-launcher-nav-inset': `${navInset}px` } : undefined;
    const openMenu = () => {
        setChosen({});
        setFocusTour(null);
        nextOpening.current += 1;
        setOpening(nextOpening.current);
    };
    const closeMenu = () => setOpening(null);
    const retryProgress = () => {
        const first = groups[0];
        if (first) columnHeadings.current.get(first.id)?.focus();
        retry();
    };
    const launch = (tour: TourDefinition, resumeStepId?: string) => {
        closeMenu();
        tourLaunchStore.requestLaunch(tour.id, resumeStepId);
    };

    return (
        <div className={styles.launcher} style={style} data-admin-tour-launcher>
            <IconButton
                icon={<QuestionMarkIcon />}
                ariaLabel={t('productTour.launcher.open')}
                ariaExpanded={open}
                ariaControls={open ? dialogBodyId : undefined}
                onClick={openMenu}
                className={styles.trigger}
                size={56}
            />
            <Modal
                open={open}
                titleKey="productTour.launcher.title"
                descriptionKey="productTour.launcher.description"
                descriptionFullWidth
                onClose={closeMenu}
                width={1240}
                scrollableBody
                className={styles.dialog}
                footer={
                    <Link to={routePathNames.userProfile} onClick={closeMenu} className={styles.manage}>
                        <TuneOutlinedIcon aria-hidden="true" />
                        {t('productTour.launcher.manage')}
                    </Link>
                }
            >
                <div id={dialogBodyId} className={styles.dialogBody}>
                    {hasProgress ? (
                        <div className={styles.summary} data-testid="tour-launcher-summary">
                            <p>
                                <strong>
                                    {t('productTour.launcher.overall', {
                                        completed: summary.completedTours,
                                        total: summary.totalTours,
                                    })}
                                </strong>
                                <span>
                                    {t('productTour.launcher.steps', {
                                        completed: summary.completedSteps,
                                        total: summary.totalSteps,
                                    })}
                                </span>
                            </p>
                            <Bar value={summary.completedSteps} max={summary.totalSteps} />
                        </div>
                    ) : (
                        <div className={styles.feedback}>
                            <p>
                                <output>{t(`productTour.launcher.progress.${progressStatus}`)}</output>
                            </p>
                            {progressStatus === 'failed' && (
                                <M3Button variant="tonal" onClick={retryProgress}>
                                    {t('productTour.launcher.progress.retry')}
                                </M3Button>
                            )}
                        </div>
                    )}
                    <div className={styles.boardFrame}>
                        <div
                            className={styles.board}
                            ref={board}
                            onScroll={measure}
                            role="group"
                            aria-label={t('productTour.launcher.board')}
                        >
                            {groups.map((group) => {
                                const Icon = themeIcons[group.id];
                                const headingId = `${dialogBodyId}-${group.id}`;
                                const activeId = chosen[group.id] ?? pickActiveTour(group.tours, recommended);
                                return (
                                    <section
                                        key={group.id}
                                        className={styles.column}
                                        aria-labelledby={headingId}
                                        data-tour-column
                                    >
                                        <header className={styles.columnHead}>
                                            <Icon aria-hidden="true" />
                                            <h3
                                                id={headingId}
                                                lang={i18n.resolvedLanguage}
                                                tabIndex={-1}
                                                ref={(element) => {
                                                    if (element) columnHeadings.current.set(group.id, element);
                                                    else columnHeadings.current.delete(group.id);
                                                }}
                                            >
                                                {t(group.titleKey)}
                                            </h3>
                                            {hasProgress && (
                                                <span className={styles.count}>
                                                    {t('productTour.launcher.completion', {
                                                        completed: group.completed,
                                                        total: group.tours.length,
                                                    })}
                                                </span>
                                            )}
                                        </header>
                                        {progressStatus !== 'loading' && (
                                            <ul className={styles.tours}>
                                                {group.tours.map((entry) => {
                                                    const { tour, status, resumeStepId } = entry;
                                                    const titleId = `${dialogBodyId}-${tour.id}`;
                                                    if (tour.id !== activeId) {
                                                        return (
                                                            <li key={tour.id}>
                                                                <button
                                                                    type="button"
                                                                    className={styles.row}
                                                                    aria-expanded={false}
                                                                    onClick={() => {
                                                                        setChosen((old) => ({
                                                                            ...old,
                                                                            [group.id]: tour.id,
                                                                        }));
                                                                        setFocusTour(tour.id);
                                                                    }}
                                                                >
                                                                    {hasProgress && <StatusIcon status={status} />}
                                                                    <span className={styles.rowTitle}>
                                                                        {t(tour.titleKey)}
                                                                    </span>
                                                                    {hasProgress && (
                                                                        <span className={styles.screenReader}>
                                                                            {t(`productTour.overview.status.${status}`)}
                                                                        </span>
                                                                    )}
                                                                </button>
                                                            </li>
                                                        );
                                                    }
                                                    const facts = describeTour(tour, status, resumeStepId);
                                                    const isRecommended = entry === recommended;
                                                    const nextKey =
                                                        status === 'in_progress' && resumeStepId
                                                            ? 'productTour.launcher.nextStep'
                                                            : 'productTour.launcher.firstStep';
                                                    return (
                                                        <li key={tour.id}>
                                                            <article
                                                                className={styles.card}
                                                                data-recommended={isRecommended || undefined}
                                                                data-status={status}
                                                            >
                                                                {isRecommended && (
                                                                    <span className={styles.chip}>
                                                                        {t(
                                                                            status === 'in_progress'
                                                                                ? 'productTour.launcher.recommended.continue'
                                                                                : 'productTour.launcher.recommended.start',
                                                                        )}
                                                                    </span>
                                                                )}
                                                                <div className={styles.cardHead}>
                                                                    {hasProgress && <StatusIcon status={status} />}
                                                                    <h4
                                                                        id={titleId}
                                                                        tabIndex={-1}
                                                                        ref={(element) => {
                                                                            if (element)
                                                                                cardHeadings.current.set(
                                                                                    tour.id,
                                                                                    element,
                                                                                );
                                                                            else cardHeadings.current.delete(tour.id);
                                                                        }}
                                                                    >
                                                                        {t(tour.titleKey)}
                                                                    </h4>
                                                                </div>
                                                                {hasProgress && (
                                                                    <span className={styles.status}>
                                                                        {t(`productTour.overview.status.${status}`)}
                                                                    </span>
                                                                )}
                                                                <p className={styles.summaryText}>
                                                                    {t(tour.summaryKey)}
                                                                </p>
                                                                <ul className={styles.meta}>
                                                                    <li>
                                                                        <ScheduleOutlinedIcon aria-hidden="true" />
                                                                        {t('productTour.launcher.minutes', {
                                                                            count: facts.minutes,
                                                                        })}
                                                                    </li>
                                                                    {hasProgress && (
                                                                        <li>
                                                                            {t('productTour.launcher.steps', {
                                                                                completed: facts.doneSteps,
                                                                                total: facts.totalSteps,
                                                                            })}
                                                                        </li>
                                                                    )}
                                                                    {hasProgress && facts.nextStepTitleKey && (
                                                                        <li className={styles.next}>
                                                                            {t(nextKey, {
                                                                                step: t(facts.nextStepTitleKey),
                                                                            })}
                                                                        </li>
                                                                    )}
                                                                </ul>
                                                                {hasProgress && (
                                                                    <Bar
                                                                        value={facts.doneSteps}
                                                                        max={facts.totalSteps}
                                                                    />
                                                                )}
                                                                <M3Button
                                                                    variant={isRecommended ? 'filled' : 'outlined'}
                                                                    icon={
                                                                        status === 'completed' ? (
                                                                            <ReplayIcon />
                                                                        ) : (
                                                                            <PlayArrowOutlinedIcon />
                                                                        )
                                                                    }
                                                                    aria-describedby={titleId}
                                                                    onClick={() => launch(tour, resumeStepId)}
                                                                >
                                                                    {t(
                                                                        tourActionLabel(
                                                                            status,
                                                                            hasProgress,
                                                                            resumeStepId,
                                                                        ),
                                                                    )}
                                                                </M3Button>
                                                            </article>
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        )}
                                    </section>
                                );
                            })}
                        </div>
                        {scroll.overflow && (
                            <>
                                <IconButton
                                    icon={<ArrowBackOutlinedIcon />}
                                    ariaLabel={t('productTour.launcher.previous')}
                                    title={t('productTour.launcher.previous')}
                                    variant="filled"
                                    disabled={scroll.atStart}
                                    onClick={() => move(-1)}
                                    className={`${styles.scrollButton} ${styles.scrollPrevious}`}
                                />
                                <IconButton
                                    icon={<ArrowForwardOutlinedIcon />}
                                    ariaLabel={t('productTour.launcher.next')}
                                    title={t('productTour.launcher.next')}
                                    variant="filled"
                                    disabled={scroll.atEnd}
                                    onClick={() => move(1)}
                                    className={`${styles.scrollButton} ${styles.scrollNext}`}
                                />
                            </>
                        )}
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default TourLauncher;
