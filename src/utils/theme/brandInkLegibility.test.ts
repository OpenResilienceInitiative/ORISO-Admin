import { describe, expect, it } from 'vite-plus/test';
import { computeOrisoPalette, type AdminContrast } from './orisoScheme';
import { contrastRatio } from '../contrastRatio';

/**
 * ORISO-Admin#1685 (Frank, dark mode): the Home count badge sank into the dark card, the selected
 * radio stayed #a5000a on it, and the sidebar's active pill carried #410001 for every brand.
 * Every brand-derived ink reads on its own fill, for the default red, yellow and blue, both schemes,
 * every contrast level.
 */
const SEEDS = ['#a5000a', '#f9a825', '#1565c0'];
const SCHEMES = ['light', 'dark'] as const;
const LEVELS: AdminContrast[] = ['standard', 'medium', 'high'];
const cases = SEEDS.flatMap((seed) =>
    SCHEMES.flatMap((scheme) => LEVELS.map((level) => [seed, scheme, level] as const)),
);

describe('brand inks on their own fills', () => {
    it.each(cases)('%s %s %s', (seed, scheme, level) => {
        const { tokens } = computeOrisoPalette({ accentDark: seed }, scheme, level);
        const pill = tokens['--m3-primary-fixed'];
        expect(contrastRatio(tokens['--m3-on-primary-fixed'], pill)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(tokens['--m3-on-primary-fixed-variant'], pill)).toBeGreaterThanOrEqual(4.5);
        expect(
            contrastRatio(tokens['--admin-nav-indicator-accent'], tokens['--admin-nav-indicator-surface']),
        ).toBeGreaterThanOrEqual(4.5);
        // The radio dot and other brand strokes: the ink, on the card the setting sits on.
        expect(
            contrastRatio(tokens['--oriso-primary-text'], tokens['--m3-surface-container-high']),
        ).toBeGreaterThanOrEqual(4.5);
    });
});

describe('the active pill ink follows the brand', () => {
    it('keeps Figma #410001 for the default red', () => {
        expect(computeOrisoPalette({ accentDark: '#a5000a' }, 'dark').tokens['--m3-on-primary-fixed']).toBe('#410001');
    });

    it.each(['#f9a825', '#1565c0'])('is a deep tone of %s, not the red #410001', (seed) => {
        const ink = computeOrisoPalette({ accentDark: seed }, 'dark').tokens['--m3-on-primary-fixed'];
        expect(ink).not.toBe('#410001');
        // Same hue family: the blue channel dominates for blue, red+green for yellow.
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16));
        if (seed === '#1565c0') expect(b).toBeGreaterThan(r);
        else expect(g).toBeGreaterThan(b);
    });
});

describe('count badge in dark', () => {
    it.each(SEEDS)('stands out from the dark card for %s (>= 3:1) and its number reads', (seed) => {
        const { tokens } = computeOrisoPalette({ accentDark: seed }, 'dark');
        const badge = tokens['--admin-alert-badge-surface'];
        expect(contrastRatio(badge, tokens['--m3-surface-container-lowest'])).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(tokens['--admin-alert-badge-on-surface'], badge)).toBeGreaterThanOrEqual(4.5);
    });
});
