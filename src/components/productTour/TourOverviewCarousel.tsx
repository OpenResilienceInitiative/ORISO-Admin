import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ArrowBackOutlined from '@mui/icons-material/ArrowBackOutlined';
import ArrowForwardOutlined from '@mui/icons-material/ArrowForwardOutlined';
import { M3Button } from '../M3Button';
import { IconButton } from '../IconButton';
import { Modal } from '../Modal';
import { toursForAudience } from './tourAudience';
import { TourLearningOverview } from './TourLearningOverview';
import { actionForTourStatus, type LaunchOverviewTour, type TourOverviewProgress } from './tourOverviewProgress';
import type { TourAudience, TourDefinition } from './types';
import styles from './tourOverviewCarousel.module.scss';

export interface TourOverviewCarouselProps {
    tours: TourDefinition[];
    audience: TourAudience;
    /** Loads the signed-in user's versioned progress for the admin surface. */
    loadProgress: () => Promise<TourOverviewProgress[]>;
    onStartTour: LaunchOverviewTour;
    overview?: { open: boolean; show: () => void; close: () => void };
}

/**
 * Profile overview of the tutorials available to the signed-in admin: title,
 * summary, versioned progress state and a Start/Continue/Restart action.
 * A newer tour version is a fresh progress scope and is offered again.
 */
export const TourOverviewCarousel = ({
    tours,
    audience,
    loadProgress,
    onStartTour,
    overview,
}: TourOverviewCarouselProps) => {
    const { t } = useTranslation();
    const [progress, setProgress] = useState<TourOverviewProgress[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const list = useRef<HTMLUListElement>(null);
    const [scroll, setScroll] = useState({ previous: false, next: false });
    const eligibleTours = toursForAudience(tours, audience);

    const updateScroll = useCallback(() => {
        const element = list.current;
        if (!element) return;
        const previous = element.scrollLeft > 2;
        const next = element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
        setScroll((old) => (old.previous === previous && old.next === next ? old : { previous, next }));
    }, []);

    useEffect(() => {
        const element = list.current;
        if (!element) return undefined;
        const frame = window.requestAnimationFrame(updateScroll);
        const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(updateScroll);
        observer?.observe(element);
        return () => {
            window.cancelAnimationFrame(frame);
            observer?.disconnect();
        };
    }, [isLoading, eligibleTours.length, updateScroll]);

    const step = (direction: -1 | 1) => {
        const element = list.current;
        const first = element?.children[0];
        const second = element?.children[1];
        if (!element || !first || !second) return;
        const stride = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
        element.scrollBy({ left: direction * stride });
    };

    useEffect(() => {
        let cancelled = false;
        loadProgress()
            .then((items) => {
                if (!cancelled) {
                    setProgress(items);
                }
            })
            .catch(() => {
                // Without progress data every tour is offered as not started.
            })
            .finally(() => {
                if (!cancelled) {
                    setIsLoading(false);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [loadProgress]);

    const progressFor = (tour: TourDefinition) =>
        progress.find((item) => item.tourId === tour.id && item.tourVersion === tour.version);

    if (isLoading) {
        return null;
    }

    if (eligibleTours.length === 0) {
        return <p className={styles.empty}>{t('productTour.overview.empty')}</p>;
    }

    return (
        <div className={styles.carousel}>
            {(overview || scroll.previous || scroll.next) && (
                <div className={styles.toolbar}>
                    {overview && (
                        <M3Button variant="tonal" onClick={overview.show}>
                            {t('productTour.learning.open')}
                        </M3Button>
                    )}
                    {(scroll.previous || scroll.next) && (
                        <div className={styles.navigation}>
                            <IconButton
                                ariaLabel={t('productTour.learning.previous')}
                                title={t('productTour.learning.previous')}
                                variant="filled"
                                icon={<ArrowBackOutlined />}
                                disabled={!scroll.previous}
                                onClick={() => step(-1)}
                            />
                            <IconButton
                                ariaLabel={t('productTour.learning.next')}
                                title={t('productTour.learning.next')}
                                variant="filled"
                                icon={<ArrowForwardOutlined />}
                                disabled={!scroll.next}
                                onClick={() => step(1)}
                            />
                        </div>
                    )}
                </div>
            )}
            <ul
                className={styles.list}
                data-tour-overview-list
                aria-label={t('productTour.overview.title')}
                ref={list}
                onScroll={updateScroll}
            >
                {eligibleTours.map((tour) => {
                    const item = progressFor(tour);
                    const status = item?.status ?? 'not_started';
                    const mode = actionForTourStatus(status);
                    const launch = () => {
                        if (mode === 'continue' && item?.currentStepId) {
                            onStartTour(tour, mode, item.currentStepId);
                        } else {
                            onStartTour(tour, mode);
                        }
                    };
                    return (
                        <li className={styles.tour} key={tour.id} data-tour-overview-card>
                            <span className={styles.status} data-status={status}>
                                {t(`productTour.overview.status.${status}`)}
                            </span>
                            <h3>{t(tour.titleKey)}</h3>
                            <p>{t(tour.summaryKey)}</p>
                            <M3Button
                                variant={mode === 'restart' ? 'outlined' : 'filled'}
                                onClick={launch}
                                className={styles.action}
                            >
                                {t(`productTour.overview.action.${mode}`)}
                            </M3Button>
                        </li>
                    );
                })}
            </ul>
            {overview && (
                <Modal
                    open={overview.open}
                    titleKey="productTour.learning.title"
                    descriptionKey="productTour.learning.description"
                    descriptionFullWidth
                    onClose={overview.close}
                    width={1180}
                    scrollableBody
                >
                    <TourLearningOverview
                        tours={eligibleTours}
                        progress={progress}
                        onStart={(tour, mode, stepId) => {
                            overview.close();
                            onStartTour(tour, mode, stepId);
                        }}
                        embedded
                    />
                </Modal>
            )}
        </div>
    );
};
