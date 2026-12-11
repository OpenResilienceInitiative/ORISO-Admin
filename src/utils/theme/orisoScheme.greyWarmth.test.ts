import { describe, expect, it } from 'vite-plus/test';
import type { TenantSeeds } from '../themeSeeds';
import { AdminContrast, computeOrisoPalette, OrisoSchemeName } from './orisoScheme';

/**
 * Grautonwärme in the Admin palette (ORISO-Frontend#2981 `greyWarmthPalettes`): the colour dialog's
 * mock-up must show the warmth the app will show. Expected hex values are the Frontend engine's own
 * (material-color-utilities 0.4.0, `TonalPalette.fromHueAndChroma(...).tone(...)`).
 */
const SEEDS: TenantSeeds = { accentDark: '#a5000a', accentLight: '#ffe2de', signal: '#b1005e' };
const withWarmth = (greyWarmth: unknown): TenantSeeds => ({ ...SEEDS, greyWarmth: greyWarmth as number });

const NEUTRALS = [
    '--m3-surface',
    '--m3-surface-container-low',
    '--m3-surface-container',
    '--m3-surface-container-high',
    '--m3-surface-container-highest',
    '--m3-on-surface',
    '--m3-on-surface-variant',
    '--m3-outline',
    '--m3-outline-variant',
] as const;

const neutrals = (greyWarmth: unknown) => {
    const { tokens } = computeOrisoPalette(withWarmth(greyWarmth));
    return NEUTRALS.map((name) => tokens[name]);
};

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

describe('computeOrisoPalette grey warmth', () => {
    const cases: [OrisoSchemeName, AdminContrast][] = [
        ['light', 'standard'],
        ['light', 'medium'],
        ['light', 'high'],
        ['dark', 'standard'],
        ['dark', 'high'],
        ['inverted', 'standard'],
    ];

    it.each(cases)('leaves the %s / %s palette exactly as it is without a value', (scheme, contrast) => {
        const today = computeOrisoPalette(SEEDS, scheme, contrast);
        [undefined, null, Number.NaN].forEach((value) => {
            expect(computeOrisoPalette(withWarmth(value), scheme, contrast)).toStrictEqual(today);
        });
    });

    it('tints the light surfaces warm (hue 50) and the lines cool for +8, like the app', () => {
        expect(neutrals(8)).toEqual([
            '#fff8f5',
            '#fff1ea',
            '#ffeadf',
            '#fae4d9',
            '#f4ded3',
            '#241913',
            '#43474c',
            '#74777d',
            '#c4c6cd',
        ]);
    });

    it('tints the light surfaces cool (hue 250.5) and the lines warm for −8, like the app', () => {
        expect(neutrals(-8)).toEqual([
            '#f7f9ff',
            '#f0f4fc',
            '#eaeef6',
            '#e4e8f1',
            '#dee3eb',
            '#171c22',
            '#50443e',
            '#82746d',
            '#d4c3bb',
        ]);
    });

    it('makes 0 a plain grey: chroma 0 on surfaces and lines', () => {
        neutrals(0).forEach((hex) => {
            const [r, g, b] = channels(hex);
            expect(r).toBe(g);
            expect(g).toBe(b);
        });
        expect(neutrals(0)[0]).toBe('#f9f9f9');
    });

    it('gets warmer with the value: red over blue grows on the container surface', () => {
        const warmth = (w: number) => {
            const [r, , b] = channels(neutrals(w)[2]);
            return r - b;
        };
        expect(warmth(-12)).toBeLessThan(warmth(-4));
        expect(warmth(-4)).toBeLessThan(warmth(0));
        expect(warmth(0)).toBeLessThan(warmth(4));
        expect(warmth(4)).toBeLessThan(warmth(12));
    });

    it('rounds to a whole step and clamps to −12 … +12', () => {
        expect(neutrals(20)).toEqual(neutrals(12));
        expect(neutrals(-30)).toEqual(neutrals(-12));
        expect(neutrals(2.4)).toEqual(neutrals(2));
        expect(neutrals(-6.6)).toEqual(neutrals(-7));
    });

    it('changes only the nine grey roles of the light palette', () => {
        const today = computeOrisoPalette(SEEDS).tokens;
        const warm = computeOrisoPalette(withWarmth(8)).tokens;
        const changed = Object.keys(today).filter((name) => today[name] !== warm[name]);
        expect(changed.sort()).toEqual([...NEUTRALS].sort());
    });

    // The Admin's own chrome never carries a grey warmth (adminPaletteSeeds); the dark and inverted
    // ladders are the Admin's, not the app's light picture.
    it.each(['dark', 'inverted'] as const)('keeps the %s scheme as it is', (scheme) => {
        expect(computeOrisoPalette(withWarmth(8), scheme)).toStrictEqual(computeOrisoPalette(SEEDS, scheme));
    });
});
