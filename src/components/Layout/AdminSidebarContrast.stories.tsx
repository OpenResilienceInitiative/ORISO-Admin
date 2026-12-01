import type { StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, waitFor } from 'storybook/test';
import sidebarMeta, { SuperAdmin } from './AdminSidebar.stories';
import { illegibleInk, inkHex } from '../../utils/storybook/legibleText';

/**
 * ORISO-Admin#1685 (Frank, sidebar in dark mode): the active pill carried #410001 for every brand, a
 * fixed dark red even on a yellow or blue platform. Its ink now follows the brand (#410001 stays for
 * the default red, Figma); every label and icon of the rail reads on the stage and on the pill.
 */
const meta = { ...sidebarMeta, title: 'Molecules/AdminSidebar/Contrast' };
export default meta;
type Story = StoryObj<typeof meta>;

const RED_PILL_INK = '#410001';

const pillFollowsBrand =
    (brandIsRed: boolean): Story['play'] =>
    async ({ canvasElement }) => {
        const active = await waitFor(() => {
            const node = canvasElement.querySelector('ul.upperSidebar > li.menuItem > a.active');
            expect(node).toBeTruthy();
            return node as Element;
        });
        // Colours ease in after the scheme is applied (transitions on color): measure once they settled.
        await waitFor(() => expect(illegibleInk(canvasElement)).toEqual([]), { timeout: 3000 });
        const ink = await waitFor(() => {
            const value = inkHex(active);
            if (brandIsRed) expect(value).toBe(RED_PILL_INK);
            else expect(value).not.toBe(RED_PILL_INK);
            return value;
        });
        await expect(ink).toMatch(/^#[0-9a-f]{6}$/);
    };

const seeded = (seed: string | undefined, scheme: 'light' | 'dark'): Story => ({
    // Without the activity-log group: its list markup has its own approved axe finding on SuperAdmin.
    args: { ...SuperAdmin.args, activityLogs: undefined },
    globals: { scheme },
    parameters: { ...sidebarMeta.parameters, ...(seed ? { orisoSeed: seed } : {}) },
    play: pillFollowsBrand(!seed),
});

export const DefaultDark = seeded(undefined, 'dark');
export const YellowDark = seeded('#f9a825', 'dark');
export const YellowLight = seeded('#f9a825', 'light');
export const BlueDark = seeded('#1565c0', 'dark');
