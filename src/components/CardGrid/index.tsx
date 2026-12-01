import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import classNames from 'classnames';
import { TileFill, TilePicture } from '../TileFill';
import conversationPicture from '../../resources/img/tile-help/conversation.webp';
import styles from './styles.module.scss';

export interface CardGridProps {
    children: ReactNode;
    /**
     * Layout floor for a single card: below this width a card no longer shares
     * a row — it wraps onto the next row instead of squishing. A row holding
     * just one card is fine by design.
     */
    minCardWidth?: number;
    /** Upper bound for cards per row. Default 3. */
    maxColumns?: number;
    /**
     * The settings raster: three columns, two or one depending on the room the grid
     * has. Tiles sit in `CardGrid.Item`, may span columns, stretch to the height of
     * their row, and show a small graphic in free space. `maxColumns` does not
     * apply, `minCardWidth` only together with `fluid`.
     */
    raster?: boolean;
    /**
     * With `raster`: as many equal columns as fit the full width, each at least
     * `minCardWidth` wide (default 260), instead of the fixed three settings columns.
     * Meant for rows of small KPI tiles. Leaves no free cells, so it shows no graphic.
     */
    fluid?: boolean;
    /**
     * With `raster`: fill free cells with the small graphic. Default true. Turn it off
     * where a picture in a data grid would read as a missing tile (e.g. statistics).
     */
    fillers?: boolean;
    /**
     * Pinterest-style flow: cards stack top to bottom inside each column, so cards of
     * different heights leave no gaps and nothing scrolls sideways. The reading order
     * runs column by column, not row by row.
     */
    masonry?: boolean;
    className?: string;
}

interface CardGridItemProps {
    children: ReactNode;
    /** Columns this tile takes while the grid has that many. Default 1. */
    span?: 1 | 2 | 3;
    className?: string;
    /** Product-tour anchor (`data-tour-target`) on the tile slot. */
    tourTarget?: string;
}

const CardGridItem = ({ children, span = 1, className, tourTarget }: CardGridItemProps) => (
    <div
        className={classNames(styles.item, { [styles.span2]: span === 2, [styles.span3]: span === 3 }, className)}
        data-admin-card-grid-item
        data-tour-target={tourTarget}
    >
        {children}
    </div>
);

interface FreeCells {
    row: number;
    column: number;
    span: number;
}

/**
 * The cells no tile takes. Which tiles a role sees and how many columns fit decides where
 * they are, so they are measured instead of written into every page.
 */
const readFreeCells = (grid: HTMLElement): FreeCells[] => {
    const { columnGap, gridTemplateColumns } = getComputedStyle(grid);
    const columns = gridTemplateColumns.split(' ').filter(Boolean);
    if (columns.length < 2) return [];

    const step = Number.parseFloat(columns[0]) + (Number.parseFloat(columnGap) || 0);
    const gridLeft = grid.getBoundingClientRect().left;
    const taken = new Map<number, Set<number>>();
    grid.querySelectorAll<HTMLElement>(':scope > [data-admin-card-grid-item]').forEach((tile) => {
        const { top, left, width } = tile.getBoundingClientRect();
        const first = Math.round((left - gridLeft) / step);
        const span = Math.max(1, Math.round((width + step - Number.parseFloat(columns[0])) / step));
        const row = taken.get(Math.round(top)) ?? new Set<number>();
        for (let column = first; column < first + span; column += 1) row.add(column);
        taken.set(Math.round(top), row);
    });

    const free: FreeCells[] = [];
    Array.from(taken.entries())
        .sort(([a], [b]) => a - b)
        .forEach(([, row], rowIndex) => {
            for (let column = 0; column < columns.length; column += 1) {
                if (!row.has(column)) {
                    const last = free[free.length - 1];
                    if (last?.row === rowIndex + 1 && last.column + last.span === column + 1) last.span += 1;
                    else free.push({ row: rowIndex + 1, column: column + 1, span: 1 });
                }
            }
        });
    return free;
};

const measureFreeCells = (grid: HTMLElement): FreeCells[] => {
    // A filler left in a column the raster has just lost would keep that column alive as an implicit track.
    const fillers = grid.querySelectorAll<HTMLElement>(':scope > [data-admin-card-grid-filler]');
    fillers.forEach((filler) => filler.style.setProperty('display', 'none'));
    const free = readFreeCells(grid);
    fillers.forEach((filler) => filler.style.removeProperty('display'));
    return free;
};

const useFreeCells = (enabled: boolean) => {
    const gridRef = useRef<HTMLDivElement>(null);
    const [freeCells, setFreeCells] = useState<FreeCells[]>([]);

    useLayoutEffect(() => {
        const grid = gridRef.current;
        if (!grid || !enabled) return undefined;
        const measure = () => {
            const next = measureFreeCells(grid);
            setFreeCells((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
        };
        measure();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(measure);
        observer.observe(grid);
        return () => observer.disconnect();
    }, [enabled]);

    return { gridRef, freeCells: enabled ? freeCells : [] };
};

const CardGridRaster = ({
    children,
    className,
    fluid = false,
    fillers = true,
    minCardWidth = 260,
}: Pick<CardGridProps, 'children' | 'className' | 'fluid' | 'fillers' | 'minCardWidth'>) => {
    const { gridRef, freeCells } = useFreeCells(fillers && !fluid);

    return (
        <div className={styles.rasterHost} data-admin-card-raster>
            <div
                ref={gridRef}
                data-admin-card-grid
                className={classNames(styles.raster, { [styles.rasterFluid]: fluid }, className)}
                style={fluid ? ({ '--card-grid-min': `${minCardWidth}px` } as CSSProperties) : undefined}
            >
                {children}
                {freeCells.map(({ row, column, span }) => (
                    <div
                        key={`${row}-${column}`}
                        className={styles.filler}
                        data-admin-card-grid-filler
                        style={{ gridRow: row, gridColumn: `${column} / span ${span}` }}
                    >
                        <TileFill visual={<TilePicture src={conversationPicture} />} />
                    </div>
                ))}
            </div>
        </div>
    );
};

/**
 * The card-level sibling of FieldGrid — one wrapper logic for whole pages:
 * wizard steps / settings cards sit side by side while they fit, wrap onto the
 * next row when they would drop under `minCardWidth`, and stack to a single
 * column on mobile. The page's fixed zones (search field + tab section above,
 * footer below) are never squeezed — cards yield by wrapping, not shrinking.
 *
 * Inside each card, FieldGrid applies the same rule to the fields.
 */
const CardGridRoot = ({
    children,
    minCardWidth,
    maxColumns = 3,
    raster,
    fluid,
    fillers,
    masonry = false,
    className,
}: CardGridProps) =>
    raster ? (
        <CardGridRaster className={className} fluid={fluid} fillers={fillers} minCardWidth={minCardWidth}>
            {children}
        </CardGridRaster>
    ) : (
        <div
            data-admin-card-grid
            className={classNames(styles.cardGrid, { [styles.masonry]: masonry }, className)}
            style={
                {
                    '--field-grid-min': `${minCardWidth ?? 400}px`,
                    '--field-grid-max-columns': maxColumns,
                } as CSSProperties
            }
        >
            {children}
        </div>
    );

export const CardGrid = Object.assign(CardGridRoot, { Item: CardGridItem });

export default CardGrid;
