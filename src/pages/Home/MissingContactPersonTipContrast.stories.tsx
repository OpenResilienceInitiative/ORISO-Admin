import type { StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, waitFor } from 'storybook/test';
import tipMeta, { PlatformAdmin } from './MissingContactPersonTip.stories';
import { drawnOpacity, fillContrast, illegibleInk } from '../../utils/storybook/legibleText';

/**
 * ORISO-Admin#1685 (Frank, Home in dark mode): the magenta count badge of "Centres without a
 * contact person" sank into the dark card. Measured as rendered: every label and icon reads
 * (4.5:1 / large 3:1 / icons 3:1) and the badge stands out from the card (3:1), per brand and scheme.
 */
const meta = { ...tipMeta, title: 'Home/Missing contact person tip/Contrast' };
export default meta;
type Story = StoryObj<typeof meta>;

const everyInkReads: Story['play'] = async ({ canvasElement }) => {
    const badge = await waitFor(() => {
        const node = canvasElement.querySelector('[class*="count"]');
        expect(node).toBeTruthy();
        return node as Element;
    });
    await waitFor(() => expect(drawnOpacity(badge)).toBe(1));
    // Colours ease in after the scheme is applied (transitions on color): measure once they settled.
    await waitFor(() => expect(illegibleInk(canvasElement)).toEqual([]), { timeout: 3000 });
    await expect(fillContrast(badge)).toBeGreaterThanOrEqual(3);
};

const seeded = (seed: string | undefined, scheme: 'light' | 'dark'): Story => ({
    args: PlatformAdmin.args,
    globals: { scheme },
    parameters: { ...tipMeta.parameters, ...(seed ? { orisoSeed: seed } : {}) },
    play: everyInkReads,
});

export const DefaultDark = seeded(undefined, 'dark');
export const YellowDark = seeded('#f9a825', 'dark');
export const YellowLight = seeded('#f9a825', 'light');
export const BlueDark = seeded('#1565c0', 'dark');
