import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ArticleOutlined from '@mui/icons-material/ArticleOutlined';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutlineOutlined';
import ExploreOutlined from '@mui/icons-material/ExploreOutlined';
import FlagOutlined from '@mui/icons-material/FlagOutlined';
import ManageAccountsOutlined from '@mui/icons-material/ManageAccountsOutlined';
import PaletteOutlined from '@mui/icons-material/PaletteOutlined';
import PersonAddAltOutlined from '@mui/icons-material/PersonAddAltOutlined';
import PlayArrowOutlined from '@mui/icons-material/PlayArrowOutlined';
import SupervisorAccountOutlined from '@mui/icons-material/SupervisorAccountOutlined';
import TuneOutlined from '@mui/icons-material/TuneOutlined';
import { M3Button } from '../M3Button';
import { getRelatedAdminTours } from './tourConnections';
import { actionForTourStatus, type LaunchOverviewTour, type TourOverviewProgress } from './tourOverviewProgress';
import type { TourDefinition } from './types';
import styles from './tourLearningOverview.module.scss';

const icons = new Map(
    Object.entries({
        'tenant-admins-add': SupervisorAccountOutlined,
        'counsellor-accounts': PersonAddAltOutlined,
        'accounts-edit-delete': ManageAccountsOutlined,
        'tenant-appearance': PaletteOutlined,
        'feature-access': TuneOutlined,
        'tenant-legal-texts': ArticleOutlined,
        'agency-legal-texts': BusinessOutlined,
        'contract-signature': ArticleOutlined,
        'registration-journeys': TuneOutlined,
        'agency-go-live': FlagOutlined,
    }),
);

const stages = [
    { key: 'orientation', ids: ['admin-introduction', 'responsibility-cascade'] },
    { key: 'team', ids: ['tenant-admins-add', 'counsellor-accounts', 'accounts-edit-delete'] },
    { key: 'setup', ids: ['tenant-appearance', 'feature-access', 'tenant-legal-texts', 'registration-journeys'] },
    { key: 'release', ids: ['contract-signature', 'agency-legal-texts', 'agency-go-live'] },
];
const stageByTour = new Map(stages.flatMap(({ key, ids }) => ids.map((id) => [id, key] as const)));

interface TourLearningOverviewProps {
    tours: TourDefinition[];
    progress: TourOverviewProgress[];
    initialTour?: string;
    embedded?: boolean;
    onStart: LaunchOverviewTour;
}

interface Connection {
    from: string;
    to: string;
}

const center = (rect: DOMRect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

const drawPath = (
    board: HTMLElement,
    canvas: HTMLCanvasElement,
    connections: Connection[],
    highlighted: string,
    relatedIds: Set<string>,
) => {
    const root = board.getBoundingClientRect();
    const ink = canvas.getContext('2d');
    if (!ink || !root.width || !root.height) return;

    const scale = window.devicePixelRatio || 1;
    Object.assign(canvas, { width: root.width * scale, height: root.height * scale });
    ink.scale(scale, scale);
    ink.translate(-root.left, -root.top);

    const rectangles = new Map(
        Array.from(board.querySelectorAll<HTMLElement>('[data-path-node]'), (node) => [
            node.dataset.pathNode,
            node.getBoundingClientRect(),
        ]),
    );
    const colors = getComputedStyle(board);
    const selectedEdge = ({ from, to }: Connection) =>
        (from === highlighted && relatedIds.has(to)) || (to === highlighted && relatedIds.has(from));
    [false, true].forEach((emphasized) => {
        ink.strokeStyle = colors.getPropertyValue(emphasized ? '--m3-primary' : '--m3-outline-variant').trim();
        ink.lineWidth = emphasized ? 2 : 1;
        ink.setLineDash(emphasized ? [] : [3, 5]);
        connections
            .filter((edge) => selectedEdge(edge) === emphasized)
            .forEach(({ from, to }) => {
                const first = rectangles.get(from);
                const second = rectangles.get(to);
                if (!first || !second) return;
                const [start, end] = first.top <= second.top ? [first, second] : [second, first];
                const x1 = center(start).x;
                const x2 = center(end).x;
                ink.beginPath();
                if (Math.abs(start.top - end.top) < 10) {
                    const y = Math.min(start.top, end.top);
                    ink.moveTo(x1, y);
                    ink.bezierCurveTo(x1, y - 15, x2, y - 15, x2, y);
                } else {
                    const y1 = start.bottom;
                    const y2 = end.top;
                    const turn = y1 + Math.min((y2 - y1) / 2, 20);
                    ink.moveTo(x1, y1);
                    ink.bezierCurveTo(x1, turn, x2, y1, x2, Math.min(y2, turn + 10));
                    ink.lineTo(x2, y2);
                }
                ink.stroke();
            });
    });
};

/** Free exploration of the same versioned catalogue offered by the profile. */
export const TourLearningOverview = ({
    tours,
    progress,
    initialTour,
    embedded = false,
    onStart,
}: TourLearningOverviewProps) => {
    const { t } = useTranslation();
    const id = useId();
    const [selectedId, setSelectedId] = useState(initialTour);
    const [hovered, setHovered] = useState<string>();
    const [focused, setFocused] = useState<string>();
    const board = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const tourButtons = useRef(new Map<string, HTMLButtonElement>());
    const selected = tours.find((tour) => tour.id === selectedId) ?? tours[0];
    const highlighted = hovered ?? focused ?? selected?.id;

    const related = useMemo(
        () => new Map(tours.map((tour) => [tour.id, getRelatedAdminTours(tour.id, tours)])),
        [tours],
    );
    const connections = useMemo(() => {
        const byPair = new Map<string, Connection>();
        related.forEach((items, from) =>
            items.forEach(({ tour }) => {
                const to = tour.id;
                byPair.set([from, to].sort().join(':'), { from, to });
            }),
        );
        return [...byPair.values()];
    }, [related]);
    const entryFor = (tour: TourDefinition) =>
        progress.find((entry) => entry.tourId === tour.id && entry.tourVersion === tour.version);
    const completed = tours.filter((tour) => entryFor(tour)?.status === 'completed').length;

    useLayoutEffect(() => {
        const layout = board.current;
        const lines = canvas.current;
        if (!layout || !lines || !highlighted) return undefined;
        const ids = new Set(related.get(highlighted)?.map(({ tour }) => tour.id));
        const paint = () => drawPath(layout, lines, connections, highlighted, ids);
        paint();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(paint);
        observer.observe(layout);
        return () => observer.disconnect();
    }, [connections, highlighted, related]);

    if (!selected) return null;

    const current = entryFor(selected);
    const tourStatus = current?.status ?? 'not_started';
    const mode = actionForTourStatus(tourStatus);
    const nearby = related.get(selected.id) ?? [];
    const connectionsForHighlight = related.get(highlighted ?? '') ?? [];
    const returnToNode = (tour: TourDefinition) => {
        setSelectedId(tour.id);
        setHovered(undefined);
        tourButtons.current.get(tour.id)?.focus();
    };

    const details = (placement: 'inline' | 'panel') => {
        const titleId = `${id}-${placement}`;
        const Icon = icons.get(selected.id) ?? ExploreOutlined;
        return (
            <section
                aria-labelledby={titleId}
                data-learning-details={placement}
                className={`${styles.details} ${placement === 'inline' ? styles.inlineDetails : styles.panelDetails}`}
            >
                <span className={styles.detailIcon} data-learning-details-icon>
                    <Icon fontSize="inherit" />
                </span>
                <span className={styles.detailStatus}>{t(`productTour.overview.status.${tourStatus}`)}</span>
                <h2 id={titleId}>{t(selected.titleKey)}</h2>
                <p>{t(selected.summaryKey)}</p>
                <M3Button
                    variant="filled"
                    icon={<PlayArrowOutlined />}
                    onClick={() => onStart(selected, mode, current?.currentStepId ?? undefined)}
                >
                    {t(`productTour.overview.action.${mode}`)}
                </M3Button>
                {nearby.length > 0 && (
                    <details open={placement === 'panel'} className={styles.connections} data-learning-connections>
                        <summary>{t('productTour.learning.connections')}</summary>
                        <ul>
                            {nearby.map(({ tour, benefitKey }) => (
                                <li key={tour.id}>
                                    <button
                                        type="button"
                                        className={styles.relatedAction}
                                        onClick={() => returnToNode(tour)}
                                    >
                                        {t(tour.titleKey)}
                                    </button>
                                    <p>{t(benefitKey)}</p>
                                </li>
                            ))}
                        </ul>
                    </details>
                )}
            </section>
        );
    };

    const completion = t('productTour.launcher.completion', { completed, total: tours.length });
    return (
        <div className={embedded ? styles.embedded : styles.root} data-learning-root>
            <header className={styles.heading} data-learning-heading>
                {!embedded && (
                    <div>
                        <h1>{t('productTour.learning.title')}</h1>
                        <p>{t('productTour.learning.description')}</p>
                    </div>
                )}
                <div className={styles.progress}>
                    <label htmlFor={`${id}-progress`}>{completion}</label>
                    <progress id={`${id}-progress`} value={completed} max={tours.length} />
                </div>
            </header>
            <div className={styles.layout} data-learning-layout>
                <div className={styles.board} data-learning-board ref={board}>
                    <canvas className={styles.lines} ref={canvas} aria-hidden="true" />
                    <ol className={styles.stages} aria-label={t('productTour.learning.title')} data-learning-stages>
                        {stages.map(({ key }) => {
                            const entries = tours.filter((tour) => (stageByTour.get(tour.id) ?? 'setup') === key);
                            if (entries.length === 0) return null;
                            return (
                                <li className={styles.stage} key={key} data-learning-stage>
                                    <h2>{t(`productTour.learning.${key}`)}</h2>
                                    <ul className={styles.nodes}>
                                        {entries.map((tour) => {
                                            const Icon = icons.get(tour.id) ?? ExploreOutlined;
                                            const status = entryFor(tour)?.status ?? 'not_started';
                                            const linked = connectionsForHighlight.some(
                                                (item) => item.tour.id === tour.id,
                                            );
                                            return (
                                                <li key={tour.id} className={styles.nodeWrapper}>
                                                    <button
                                                        type="button"
                                                        data-path-node={tour.id}
                                                        data-learning-node
                                                        data-related={linked || undefined}
                                                        aria-pressed={tour.id === selected.id}
                                                        className={styles.node}
                                                        ref={(node) => {
                                                            if (node) tourButtons.current.set(tour.id, node);
                                                            else tourButtons.current.delete(tour.id);
                                                        }}
                                                        onClick={() => setSelectedId(tour.id)}
                                                        onPointerEnter={(event) => {
                                                            if (event.pointerType === 'mouse') setHovered(tour.id);
                                                        }}
                                                        onPointerLeave={() => setHovered(undefined)}
                                                        onFocus={() => setFocused(tour.id)}
                                                        onBlur={() => setFocused(undefined)}
                                                    >
                                                        <span className={styles.nodeIcon} data-learning-node-icon>
                                                            <Icon fontSize="inherit" />
                                                        </span>
                                                        <span className={styles.nodeCopy}>
                                                            <span className={styles.nodeTitle}>{t(tour.titleKey)}</span>
                                                            <span className={styles.nodeStatus}>
                                                                {t(`productTour.overview.status.${status}`)}
                                                            </span>
                                                        </span>
                                                        {status === 'completed' && (
                                                            <CheckCircleOutline
                                                                className={styles.check}
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                    </button>
                                                    {tour.id === selected.id && details('inline')}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </li>
                            );
                        })}
                    </ol>
                </div>
                {details('panel')}
            </div>
        </div>
    );
};
