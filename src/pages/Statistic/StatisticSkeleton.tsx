import cardStyles from '../../components/Card/styles.module.scss';
import { CardGrid } from '../../components/CardGrid';
import styles from './statisticSkeleton.module.scss';

/** As many tiles as the dashboard shows on its first load: four key figures and four channels. */
export const STATISTIC_SKELETON_METRICS = 8;

export interface StatisticSkeletonProps {
    /** Read out by screen readers while the figures load, e.g. "Statistik wird geladen …". */
    label: string;
}

const Bar = ({ className }: { className: string }) => <span className={`${styles.bar} ${className}`} aria-hidden />;

/**
 * Loading state of the statistics dashboard: the tiles and charts in their final places, as calm grey shapes,
 * so nothing jumps when the numbers arrive. It uses the same grids and card surfaces as the loaded page.
 */
export const StatisticSkeleton = ({ label }: StatisticSkeletonProps) => (
    <div className={styles.root} role="status" aria-busy="true" aria-label={label}>
        <span className={styles.visuallyHidden}>{label}</span>
        <CardGrid raster fluid minCardWidth={280} className="statisticDashboard__summaryGrid">
            {Array.from({ length: STATISTIC_SKELETON_METRICS }, (_, index) => (
                // eslint-disable-next-line react/no-array-index-key -- purely presentational placeholders
                <CardGrid.Item key={index}>
                    <div
                        className={`${cardStyles.card} statisticDashboard__metricCard ${styles.metric}`}
                        data-statistic-skeleton="metric"
                    >
                        <div className={styles.header}>
                            <span className={`${styles.bar} ${styles.icon}`} aria-hidden />
                            <Bar className={styles.title} />
                        </div>
                        <div className={styles.body}>
                            <Bar className={styles.value} />
                            <Bar className={styles.caption} />
                        </div>
                    </div>
                </CardGrid.Item>
            ))}
        </CardGrid>
        <CardGrid raster fillers={false} className="statisticDashboard__chartGrid">
            <CardGrid.Item span={2}>
                <div
                    className={`${cardStyles.card} statisticDashboard__chartCard ${styles.chart}`}
                    data-statistic-skeleton="chart"
                >
                    <Bar className={styles.title} />
                    <div className={styles.bars}>
                        {[44, 72, 58, 86, 64, 38, 52].map((height, index) => (
                            <span
                                // eslint-disable-next-line react/no-array-index-key -- purely presentational placeholders
                                key={index}
                                className={`${styles.bar} ${styles.column}`}
                                style={{ height: `${height}%` }}
                                aria-hidden
                            />
                        ))}
                    </div>
                </div>
            </CardGrid.Item>
            <CardGrid.Item>
                <div
                    className={`${cardStyles.card} statisticDashboard__chartCard ${styles.chart}`}
                    data-statistic-skeleton="chart"
                >
                    <Bar className={styles.title} />
                    <span className={styles.ring} aria-hidden />
                </div>
            </CardGrid.Item>
        </CardGrid>
    </div>
);
