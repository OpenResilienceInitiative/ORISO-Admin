import { useCallback, useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { Card } from '../Card';
import { M3Switch } from '../M3Switch';
import { resolveVisibleLinksTabs } from '../../constants/linksAccess';
import { useUserRoles } from '../../hooks/useUserRoles.hook';
import { ReactComponent as TopicIcon } from '../../resources/img/svg/topic.svg';
import { TourOverviewCarousel } from './TourOverviewCarousel';
import { adminTours, isAdminTourAvailable } from './tourDefinitions';
import { tourLaunchStore, useTourLaunchState } from './tourLaunchStore';
import { useTourAudience } from './tourAudience';
import { useTourLauncherVisible } from './tourLauncherPreference';
import { versionedTourProgressRepository } from './versionedTourProgressRepository';
import type { LaunchOverviewTour } from './tourOverviewProgress';
import styles from './tourOverviewSection.module.scss';

const LEARNING_OVERVIEW_HASH = '#rundgaenge';

/**
 * Profile card wiring the tutorial carousel to the versioned progress API.
 * Starting a tour only requests it: the global `TourHost` in the protected
 * layout runs it, so the tour survives the navigation of its own steps.
 * The card also holds the per-user switch for the "?" tour launcher.
 */
export const TourOverviewSection = () => {
    const { t } = useTranslation();
    const switchId = useId();
    const location = useLocation();
    const navigate = useNavigate();
    const audience = useTourAudience();
    const { isSuperAdmin, isTenantScopedAdmin, hasRole } = useUserRoles();
    const hasJourneySettingsScope = isSuperAdmin || isTenantScopedAdmin;
    const allowsCounsellorInvites = resolveVisibleLinksTabs({ isSuperAdmin, hasRole }).includes('counsellor');
    const availableTours = useMemo(
        () =>
            adminTours.filter((tour) =>
                isAdminTourAvailable(tour, hasJourneySettingsScope, undefined, allowsCounsellorInvites),
            ),
        [hasJourneySettingsScope, allowsCounsellorInvites],
    );
    const [launcherVisible, setLauncherVisible] = useTourLauncherVisible();
    const { progressRevision } = useTourLaunchState();

    // A new revision (a tour just finished) gives the carousel a new loader,
    // so the card shows the freshly saved status.
    const loadProgress = useCallback(
        () => versionedTourProgressRepository.getProgress(),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the revision is the reload trigger
        [progressRevision],
    );

    const handleStartTour = useCallback<LaunchOverviewTour>((tour, mode, currentStepId) => {
        tourLaunchStore.requestLaunch(tour.id, mode === 'continue' ? currentStepId : undefined);
    }, []);

    const overviewOpen = location.hash === LEARNING_OVERVIEW_HASH;
    const setOverviewOpen = (open: boolean) => {
        navigate(
            { pathname: location.pathname, search: location.search, hash: open ? LEARNING_OVERVIEW_HASH : '' },
            { replace: true },
        );
    };

    return (
        <Card
            titleKey="productTour.overview.title"
            subTitleKey="productTour.overview.subtitle"
            headerIcon={<TopicIcon />}
            cardTitleClassName={styles.cardHeading}
            dataTestId="profile-tours-card"
        >
            <TourOverviewCarousel
                tours={availableTours}
                audience={audience}
                loadProgress={loadProgress}
                onStartTour={handleStartTour}
                overview={{
                    open: overviewOpen,
                    show: () => setOverviewOpen(true),
                    close: () => setOverviewOpen(false),
                }}
            />
            <div className={styles.launcherSwitch}>
                <div>
                    <label htmlFor={switchId} className="m3-body-large">
                        {t('productTour.launcher.switch')}
                    </label>
                    <p className={`${styles.launcherSwitchHint} m3-body-medium`}>
                        {t('productTour.launcher.switchHelp')}
                    </p>
                </div>
                <M3Switch
                    id={switchId}
                    label={t('productTour.launcher.switch')}
                    checked={launcherVisible}
                    onChange={setLauncherVisible}
                    showStateLabel
                />
            </div>
        </Card>
    );
};
