import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import CloseIcon from '@mui/icons-material/Close';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import GavelOutlinedIcon from '@mui/icons-material/GavelOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import QuestionMarkIcon from '@mui/icons-material/QuestionMark';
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
    const [activeThemeId, setActiveThemeId] = useState<TourThemeId | null>(null);
    const themeButtons = useRef(new Map<TourThemeId, HTMLButtonElement>());
    const restoreTheme = useRef<TourThemeId | null>(null);
    const detailTitle = useRef<HTMLHeadingElement>(null);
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
    const navInset = useMobileNavInset(visible);
    const activeTheme = groups.find(({ id }) => id === activeThemeId);
    const summary = useMemo(() => summarizeTourProgress(groups), [groups]);

    useEffect(() => {
        if (!visible) setOpening(null);
    }, [visible]);

    useEffect(() => {
        if (!open) return;
        if (activeThemeId) detailTitle.current?.focus();
        else if (restoreTheme.current) {
            themeButtons.current.get(restoreTheme.current)?.focus();
            restoreTheme.current = null;
        }
    }, [open, activeThemeId]);

    if (!visible) return null;

    const style: (CSSProperties & { '--tour-launcher-nav-inset': string }) | undefined =
        navInset > 0 ? { '--tour-launcher-nav-inset': `${navInset}px` } : undefined;
    const completion = (completed: number, total: number) => t('productTour.launcher.completion', { completed, total });
    const openMenu = () => {
        setActiveThemeId(null);
        restoreTheme.current = null;
        nextOpening.current += 1;
        setOpening(nextOpening.current);
    };
    const closeMenu = () => setOpening(null);
    const retryProgress = () => {
        const firstTheme = groups[0];
        const focusTarget = detailTitle.current ?? (firstTheme && themeButtons.current.get(firstTheme.id));
        focusTarget?.focus();
        retry();
    };
    const progressFeedback = !hasProgress && (
        <div>
            <p>
                <output>{t(`productTour.launcher.progress.${progressStatus}`)}</output>
            </p>
            {progressStatus === 'failed' && (
                <M3Button variant="tonal" onClick={retryProgress}>
                    {t('productTour.launcher.progress.retry')}
                </M3Button>
            )}
        </div>
    );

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
                onClose={closeMenu}
                closable={false}
                width={662}
                scrollableBody
                className={styles.dialog}
            >
                <div id={dialogBodyId} className={styles.dialogBody}>
                    <IconButton
                        icon={<CloseIcon />}
                        ariaLabel={t('productTour.launcher.close')}
                        onClick={closeMenu}
                        className={styles.close}
                    />
                    {activeTheme ? (
                        <section className={styles.detail} aria-labelledby={`${dialogBodyId}-theme`}>
                            <div className={styles.detailHeader}>
                                <M3Button
                                    icon={<ArrowBackIcon />}
                                    onClick={() => {
                                        restoreTheme.current = activeTheme.id;
                                        setActiveThemeId(null);
                                    }}
                                >
                                    {t('productTour.launcher.allThemes')}
                                </M3Button>
                                <h2 id={`${dialogBodyId}-theme`} ref={detailTitle} tabIndex={-1}>
                                    {t(activeTheme.titleKey)}
                                </h2>
                                {hasProgress && <p>{completion(activeTheme.completed, activeTheme.tours.length)}</p>}
                            </div>
                            {progressFeedback}
                            {progressStatus !== 'loading' && (
                                <ul className={styles.tours}>
                                    {activeTheme.tours.map(({ tour, status, resumeStepId }) => (
                                        <li key={tour.id}>
                                            <button
                                                type="button"
                                                className={styles.tour}
                                                onClick={() => {
                                                    closeMenu();
                                                    tourLaunchStore.requestLaunch(tour.id, resumeStepId);
                                                }}
                                            >
                                                <span className={styles.tourIcon} aria-hidden="true">
                                                    {status === 'completed' ? (
                                                        <CheckCircleOutlineIcon />
                                                    ) : (
                                                        <PlayArrowOutlinedIcon />
                                                    )}
                                                </span>
                                                <span className={styles.tourText}>
                                                    <span className={styles.tourTitle}>{t(tour.titleKey)}</span>
                                                    {hasProgress && (
                                                        <span className={styles.tourStatus}>
                                                            {t(`productTour.overview.status.${status}`)}
                                                        </span>
                                                    )}
                                                </span>
                                                <span className={styles.tourAction}>
                                                    {t(tourActionLabel(status, hasProgress, resumeStepId))}
                                                </span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    ) : (
                        <>
                            {progressFeedback}
                            <div className={styles.orbit} data-single-theme={groups.length === 1}>
                                {groups.length > 1 && (
                                    <div className={styles.hub}>
                                        <ExploreOutlinedIcon aria-hidden="true" />
                                        {hasProgress && (
                                            <span data-testid="tour-launcher-summary">
                                                <span>
                                                    {t('productTour.launcher.overall', {
                                                        completed: summary.completedTours,
                                                        total: summary.totalTours,
                                                    })}
                                                </span>
                                                <span className={styles.hubSteps}>
                                                    {t('productTour.launcher.steps', {
                                                        completed: summary.completedSteps,
                                                        total: summary.totalSteps,
                                                    })}
                                                </span>
                                            </span>
                                        )}
                                    </div>
                                )}
                                <ul className={styles.themes} aria-label={t('productTour.launcher.allThemes')}>
                                    {groups.map((group, index) => {
                                        const Icon = themeIcons[group.id];
                                        const angle = (index / groups.length) * 2 * Math.PI - Math.PI / 2;
                                        const position: CSSProperties &
                                            Record<'--theme-x' | '--theme-y' | '--theme-index', number> = {
                                            '--theme-x': groups.length === 1 ? 0 : Math.cos(angle),
                                            '--theme-y': groups.length === 1 ? 0 : Math.sin(angle),
                                            '--theme-index': index,
                                        };
                                        const progressId = `${dialogBodyId}-${group.id}-progress`;
                                        return (
                                            <li className={styles.theme} style={position} key={group.id}>
                                                <button
                                                    type="button"
                                                    className={styles.themeButton}
                                                    aria-describedby={hasProgress ? progressId : undefined}
                                                    ref={(element) => {
                                                        if (element) themeButtons.current.set(group.id, element);
                                                        else themeButtons.current.delete(group.id);
                                                    }}
                                                    onClick={() => setActiveThemeId(group.id)}
                                                >
                                                    <Icon aria-hidden="true" />
                                                    <span lang={i18n.resolvedLanguage}>{t(group.titleKey)}</span>
                                                    {hasProgress && (
                                                        <span className={styles.themeCount} aria-hidden="true">
                                                            {group.completed} / {group.tours.length}
                                                        </span>
                                                    )}
                                                </button>
                                                {hasProgress && (
                                                    <span id={progressId} className={styles.screenReader}>
                                                        {completion(group.completed, group.tours.length)}
                                                    </span>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        </>
                    )}
                    <Link to={routePathNames.userProfile} onClick={closeMenu} className={styles.manage}>
                        <TuneOutlinedIcon aria-hidden="true" />
                        {t('productTour.launcher.manage')}
                    </Link>
                </div>
            </Modal>
        </div>
    );
};

export default TourLauncher;
