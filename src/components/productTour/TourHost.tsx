import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import routePathNames from '../../appConfig';
import { getRelatedAdminTours } from './tourConnections';
import { TourConnectionsContext } from './TourConnectionsContext';
import { resolveVisibleLinksTabs } from '../../constants/linksAccess';
import { useUserRoles } from '../../hooks/useUserRoles.hook';
import { useSnackbar } from '../Snackbar';
import { ProductTourAdapter } from './ProductTourAdapter';
import { ProductTourTooltip } from './ProductTourTooltip';
import { adminTours, isAdminTourAvailable } from './tourDefinitions';
import { resolveTourAudience, toursForAudience } from './tourAudience';
import { tourLaunchStore, useTourLaunchState } from './tourLaunchStore';
import { versionedTourProgressRepository } from './versionedTourProgressRepository';
import { createTourRouteResolver } from './tourRouteParams';
import type { TourDefinition, TourProgress } from './types';

export interface TourHostProps {
    /** Tours the host may run; defaults to the tours enabled in the admin app. */
    tours?: TourDefinition[];
}

/**
 * Global Admin tour host, mounted once in the protected layout. It renders the
 * requested tour outside every page, so a step that navigates does not unmount
 * the tour, and it persists the terminal status through the versioned API.
 */
export const TourHost = ({ tours = adminTours }: TourHostProps) => {
    const { t } = useTranslation();
    const { error: notifyError } = useSnackbar();
    const { request } = useTourLaunchState();
    const { hasRole, isSuperAdmin, isStatisticsReader, isTenantScopedAdmin } = useUserRoles();
    const navigate = useNavigate();
    const pendingWrites = useRef(new Map<string, Promise<void>>());
    // A quick return to the same tour must never let an older checkpoint replace a newer one.
    const saveProgress = useCallback(
        (progress: TourProgress) => {
            const key = JSON.stringify([progress.tourId, progress.tourVersion]);
            const pending = pendingWrites.current;
            const previous = pending.get(key);
            const write = async () => {
                try {
                    await versionedTourProgressRepository.saveProgress(progress);
                } catch {
                    notifyError({
                        title: t('productTour.overview.title'),
                        description: t('addons.error.save'),
                    });
                    return;
                }
                tourLaunchStore.refreshProgress();
            };
            const result = previous ? previous.then(write, write) : write();
            pending.set(key, result);
            const release = () => {
                if (pending.get(key) === result) pending.delete(key);
            };
            result.then(release, release);
            return result;
        },
        [notifyError, t],
    );
    const available = useMemo(() => {
        if (isStatisticsReader) return [];
        const tabs = resolveVisibleLinksTabs({ isSuperAdmin, hasRole });
        return toursForAudience(tours, resolveTourAudience(isSuperAdmin, hasRole)).filter((candidate) =>
            isAdminTourAvailable(
                candidate,
                isSuperAdmin || isTenantScopedAdmin,
                undefined,
                tabs.includes('counsellor'),
            ),
        );
    }, [tours, isStatisticsReader, isSuperAdmin, isTenantScopedAdmin, hasRole]);
    const tour = request ? available.find((candidate) => candidate.id === request.tourId) : undefined;
    const related = useMemo(() => getRelatedAdminTours(tour?.id ?? '', available), [tour, available]);
    const followUp = tour?.followUp;
    const allowedFollowUp =
        followUp &&
        !isStatisticsReader &&
        resolveVisibleLinksTabs({ isSuperAdmin, hasRole }).includes(followUp.requiredLinksTab) &&
        available.some((candidate) => candidate.id === followUp.tourId)
            ? followUp
            : undefined;
    // One resolver per run: a restarted tour looks up the first centre again.
    const resolveRoute = useMemo(() => createTourRouteResolver(), [request?.requestedAt]);

    useEffect(() => {
        if (request && !tour) {
            tourLaunchStore.cancel();
        }
    }, [request, tour]);

    const handleTerminalStatus = useCallback(
        async (progress: TourProgress, followUpSelected?: boolean) => {
            if (tourLaunchStore.getSnapshot().request?.requestedAt !== request?.requestedAt) return;
            const saving = saveProgress(progress);
            const nextTourId =
                followUpSelected && progress.status === 'completed' ? allowedFollowUp?.tourId : undefined;
            if (nextTourId) {
                tourLaunchStore.requestLaunch(nextTourId);
            } else {
                tourLaunchStore.cancel();
            }
            await saving;
        },
        [allowedFollowUp, request?.requestedAt, saveProgress],
    );

    const connections = useMemo(
        () => ({
            related,
            leaveStep(index: number, destination?: string) {
                const step = tour?.steps[index];
                if (
                    !request ||
                    !tour ||
                    !step ||
                    tourLaunchStore.getSnapshot().request?.requestedAt !== request.requestedAt ||
                    (destination && !related.some(({ tour: next }) => next.id === destination))
                )
                    return;
                const status = index === tour.steps.length - 1 ? 'completed' : 'in_progress';
                // Keep the source resumable when exploring another topic halfway through.
                saveProgress({
                    tourId: tour.id,
                    tourVersion: tour.version,
                    status,
                    currentStepId: step.id,
                });
                if (destination) {
                    tourLaunchStore.requestLaunch(destination);
                } else {
                    tourLaunchStore.cancel();
                    navigate(`${routePathNames.userProfile}#rundgaenge`);
                }
            },
        }),
        [related, request, tour, navigate, saveProgress],
    );

    if (!request || !tour) {
        return null;
    }

    return (
        <TourConnectionsContext.Provider value={connections}>
            <ProductTourAdapter
                key={request.requestedAt}
                tour={tour}
                resumeStepId={request.resumeStepId}
                active
                tooltipComponent={ProductTourTooltip}
                followUpLabelKey={allowedFollowUp?.labelKey}
                onTerminalStatus={handleTerminalStatus}
                onAbort={tourLaunchStore.cancel}
                resolveRoute={resolveRoute}
            />
        </TourConnectionsContext.Provider>
    );
};

export default TourHost;
