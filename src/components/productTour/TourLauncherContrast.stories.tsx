import type { StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves for TypeScript and Vite
import { expect, waitFor } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import launcherMeta from './TourLauncher.stories';
import { illegibleInk, inkHex, parseColour } from '../../utils/storybook/legibleText';
import { contrastRatio } from '../../utils/contrastRatio';
import { lightnessOf } from '../../utils/theme/neutralTone';

/**
 * ORISO-Admin#1685 round 3 (Frank): the round "?" help FAB bottom right is an active control. In dark it
 * was the pale primary (#ffe2de for red), which reads as a disabled grey. It is now --admin-control-active:
 * the brand fill in light, the brand's light accent (tone 80) in dark, >= 3:1 against the page, with its
 * own ink on it.
 */
const meta = { ...launcherMeta, title: 'Molecules/ProductTour/TourLauncher/Contrast' };
export default meta;
type Story = StoryObj<typeof meta>;

const hex = (value: string) => {
    const rgba = parseColour(value);
    if (!rgba) throw new Error(`cannot read colour ${value}`);
    return `#${rgba
        .slice(0, 3)
        .map((part) => Math.round(part).toString(16).padStart(2, '0'))
        .join('')}`;
};

const fabLooksActive: Story['play'] = async ({ canvas, canvasElement }) => {
    const fab = await canvas.findByRole('button', { name: /Rundgänge öffnen|Open tours/ });
    const root = getComputedStyle(document.documentElement);
    // Light without a brand runs on the static stylesheet (no engine tokens): the default red.
    const active = root.getPropertyValue('--admin-control-active').trim().toLowerCase() || '#a5000a';
    await waitFor(() => expect(hex(getComputedStyle(fab).backgroundColor)).toBe(active));
    const page = root.getPropertyValue('--admin-workspace-background').trim() || '#fcf9f9';
    expect(contrastRatio(active, page)).toBeGreaterThanOrEqual(3);
    // The "?" glyph reads on the FAB.
    expect(contrastRatio(inkHex(fab), active)).toBeGreaterThanOrEqual(3);
    await waitFor(() => expect(illegibleInk(canvasElement)).toEqual([]), { timeout: 3000 });
};

const seeded = (seed: string | undefined, scheme: 'light' | 'dark'): Story => ({
    globals: { scheme },
    parameters: { ...meta.parameters, ...(seed ? { orisoSeed: seed } : {}) },
    play: fabLooksActive,
});

export const DefaultDark = seeded(undefined, 'dark');
export const DefaultLight = seeded(undefined, 'light');
export const YellowDark = seeded('#f9a825', 'dark');
export const YellowLight = seeded('#f9a825', 'light');
export const BlueDark = seeded('#1565c0', 'dark');

/**
 * Open menu in dark: the tour pills and "Rundgänge verwalten" were light rose / pale grey cards on the dark
 * workspace (the shared roles they used are inverted there). They are now dark M3 containers with a light,
 * readable label.
 */
const pillsAreDark: Story['play'] = async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: /Rundgänge öffnen|Open tours/ }));
    const intro = await canvas.findByRole('button', { name: 'Einführung in die Verwaltung' });
    const manage = canvas.getByRole('link', { name: 'Rundgänge verwalten' });
    const fill = (pill: HTMLElement) => hex(getComputedStyle(pill).backgroundColor);
    await waitFor(() => {
        [intro, manage].forEach((pill) => {
            expect(lightnessOf(fill(pill))).toBeLessThan(40);
            expect(contrastRatio(inkHex(pill), fill(pill))).toBeGreaterThanOrEqual(4.5);
        });
    });
    await waitFor(() => expect(illegibleInk(canvasElement)).toEqual([]), { timeout: 3000 });
};

const openDark = (seed: string | undefined): Story => ({
    ...seeded(seed, 'dark'),
    beforeEach({ msw }) {
        msw.use(
            http.get('*/service/users/tutorials/progress', () =>
                HttpResponse.json([
                    { surface: 'admin', tourId: 'admin-introduction', tourVersion: 1, status: 'in_progress' },
                ]),
            ),
        );
    },
    play: pillsAreDark,
});

export const OpenDefaultDark = openDark(undefined);
export const OpenYellowDark = openDark('#f9a825');

/**
 * Open menu in light: the tours are calm surface pills with the brand only on the compass (#1724); nine
 * brand-filled pills read as one red wall. The label stays readable on its pill.
 */
export const OpenDefaultLight: Story = {
    ...OpenDefaultDark,
    globals: { scheme: 'light' },
    play: async ({ canvas, canvasElement, userEvent }) => {
        await userEvent.click(await canvas.findByRole('button', { name: /Rundgänge öffnen|Open tours/ }));
        const intro = await canvas.findByRole('button', { name: 'Einführung in die Verwaltung' });
        const fill = hex(getComputedStyle(intro).backgroundColor);
        await waitFor(() => expect(contrastRatio(inkHex(intro), fill)).toBeGreaterThanOrEqual(4.5));
        await waitFor(() => expect(illegibleInk(canvasElement)).toEqual([]), { timeout: 3000 });
    },
};
