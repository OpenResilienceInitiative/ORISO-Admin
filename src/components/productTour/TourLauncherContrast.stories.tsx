import type { StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves for TypeScript and Vite
import { expect, screen, waitFor, within } from 'storybook/test';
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
 * Open board in dark: the open tour card was a light card on the dark workspace in earlier drafts. It is a
 * dark M3 surface with a light, readable title, and nothing in the dialog is illegible.
 */
const openCard = async ({ canvas, userEvent }: Parameters<NonNullable<Story['play']>>[0]) => {
    await userEvent.click(await canvas.findByRole('button', { name: /Rundgänge öffnen|Open tours/ }));
    const title = await screen.findByRole('heading', { name: 'Einführung in die Verwaltung' });
    const card = title.closest('article') as HTMLElement;
    await waitFor(() => expect(within(card).getByText('In Bearbeitung')).toBeVisible());
    return { title, card };
};

const pillsAreDark: Story['play'] = async (context) => {
    const { title, card } = await openCard(context);
    const fill = hex(getComputedStyle(card).backgroundColor);
    await waitFor(() => {
        expect(lightnessOf(fill)).toBeLessThan(40);
        expect(contrastRatio(inkHex(title), fill)).toBeGreaterThanOrEqual(4.5);
    });
    await waitFor(() => expect(illegibleInk(screen.getByRole('dialog'))).toEqual([]), { timeout: 3000 });
};

const openDark = (seed: string | undefined): Story => ({
    ...seeded(seed, 'dark'),
    parameters: {
        ...seeded(seed, 'dark').parameters,
        msw: {
            handlers: [
                http.get('*/service/users/tutorials/progress', () =>
                    HttpResponse.json([
                        { surface: 'admin', tourId: 'admin-introduction', tourVersion: 1, status: 'in_progress' },
                    ]),
                ),
            ],
        },
    },
    play: pillsAreDark,
});

export const OpenDefaultDark = openDark(undefined);
export const OpenYellowDark = openDark('#f9a825');

/**
 * Open board in light: the open tour card keeps text legible on a calm surface.
 */
export const OpenDefaultLight: Story = {
    ...OpenDefaultDark,
    globals: { scheme: 'light' },
    play: async (context) => {
        const { title, card } = await openCard(context);
        const fill = hex(getComputedStyle(card).backgroundColor);
        await waitFor(() => expect(contrastRatio(inkHex(title), fill)).toBeGreaterThanOrEqual(4.5));
        await waitFor(() => expect(illegibleInk(screen.getByRole('dialog'))).toEqual([]), { timeout: 3000 });
    },
};
