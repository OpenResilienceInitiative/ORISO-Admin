import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- valid `storybook` package-exports subpath; the eslint resolver predates exports maps
import { expect } from 'storybook/test';
import { StatisticSkeleton } from './StatisticSkeleton';

const meta = {
    component: StatisticSkeleton,
    parameters: { layout: 'padded' },
    args: { label: 'Statistik wird geladen …' },
    decorators: [
        (Story) => (
            <div className="statisticDashboard">
                <Story />
            </div>
        ),
    ],
} satisfies Meta<typeof StatisticSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Eight tiles and two charts in their final places; one status for screen readers, no spinner. */
export const Default: Story = {
    play: async ({ canvas, canvasElement }) => {
        await expect(canvas.getByRole('status')).toHaveTextContent('Statistik wird geladen …');
        await expect(canvasElement.querySelectorAll('[data-statistic-skeleton="metric"]')).toHaveLength(8);
        await expect(canvasElement.querySelectorAll('[data-statistic-skeleton="chart"]')).toHaveLength(2);
    },
};

/** On a phone the tiles stack in one column and nothing scrolls sideways. */
export const Phone: Story = {
    globals: { viewport: { value: 'phone', isRotated: false } },
    play: async ({ canvas, canvasElement }) => {
        await expect(canvas.getByRole('status')).toHaveTextContent('Statistik wird geladen …');
        // One column on a phone: every tile starts at the same left edge.
        const tiles = [...canvasElement.querySelectorAll('[data-statistic-skeleton="metric"]')];
        await expect(new Set(tiles.map((tile) => Math.round(tile.getBoundingClientRect().left))).size).toBe(1);
        await expect(canvasElement.ownerDocument.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    },
};
