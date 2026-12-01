import { describe, expect, it } from 'vite-plus/test';
import { contrastRatio } from '../contrastRatio';
import { computeOrisoPalette, FOCUS_RING_MIN_CONTRAST } from './orisoScheme';
import { lightnessOf } from './neutralTone';

/**
 * Active controls (selected radio dot and ring, switch track when on, ticked checkbox, the "?" help FAB) must
 * look active (Frank, round 3): the brand fill in light, the brand's light accent (tone ~80) in dark, like the
 * Frontend. Not the pale near-grey dark primary (#ffe2de for red: reads as inactive), not the raw fill (red on
 * dark, 1.8:1). >= 3:1 (WCAG 1.4.11) on every surface, every scheme and contrast level.
 */
const SURFACES = [
    '--admin-workspace-background',
    '--admin-form-card-surface',
    '--admin-field-surface',
    '--m3-surface',
    '--m3-surface-container',
    '--m3-surface-container-high',
];
const LIGHT_DEFAULTS: Record<string, string> = {
    '--admin-form-card-surface': '#eae7e8',
    '--admin-field-surface': '#ffffff',
};
const seeds = { red: '#a5000a', yellow: '#f9a825', blue: '#1565c0' };
const cases = Object.entries(seeds).flatMap(([brand, seed]) =>
    (['light', 'dark'] as const).flatMap((scheme) =>
        (['standard', 'medium', 'high'] as const).map((contrast) => ({ brand, seed, scheme, contrast })),
    ),
);
const spread = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
    return Math.max(r, g, b) - Math.min(r, g, b);
};

describe('active controls look active in every scheme', () => {
    it.each(cases)('$brand $scheme $contrast: >= 3:1 on every surface, with a readable tick', (c) => {
        const { tokens } = computeOrisoPalette({ accentDark: c.seed }, c.scheme, c.contrast);
        const fill = tokens['--admin-control-active'];
        expect(fill).toMatch(/^#[0-9a-f]{6}$/);
        SURFACES.map((name) => [name, tokens[name] ?? (c.scheme === 'light' ? LIGHT_DEFAULTS[name] : undefined)])
            .filter((entry): entry is [string, string] => Boolean(entry[1]))
            .forEach(([name, surface]) =>
                expect(contrastRatio(fill, surface), `${fill} on ${name} ${surface}`).toBeGreaterThanOrEqual(
                    FOCUS_RING_MIN_CONTRAST,
                ),
            );
        // The tick, thumb and "?" glyph are graphics on the fill: 3:1 (WCAG 1.4.11).
        expect(contrastRatio(tokens['--admin-on-control-active'], fill)).toBeGreaterThanOrEqual(3);
    });

    it.each(Object.entries(seeds))(
        '%s dark: the light brand accent, a real colour, not the pale primary',
        (_, seed) => {
            const { tokens } = computeOrisoPalette({ accentDark: seed }, 'dark');
            const fill = tokens['--admin-control-active'];
            expect(lightnessOf(fill)).toBeGreaterThan(70);
            expect(lightnessOf(fill)).toBeLessThan(88);
            // Colourful like a hue (the pale primary #ffe2de spreads 33, a grey 0).
            expect(spread(fill)).toBeGreaterThanOrEqual(60);
            expect(fill).not.toBe(tokens['--m3-primary']);
            expect(fill).not.toBe(seed);
        },
    );

    it('dark red is a light pink-red, dark yellow a light yellow, dark blue a light blue', () => {
        const dark = (seed: string) =>
            computeOrisoPalette({ accentDark: seed }, 'dark').tokens['--admin-control-active'];
        const [rr, rg, rb] = [1, 3, 5].map((at) => parseInt(dark(seeds.red).slice(at, at + 2), 16));
        expect(rr).toBeGreaterThan(rg);
        expect(rr).toBeGreaterThan(rb);
        const [yr, yg, yb] = [1, 3, 5].map((at) => parseInt(dark(seeds.yellow).slice(at, at + 2), 16));
        expect(Math.min(yr, yg)).toBeGreaterThan(yb);
        const [br, , bb] = [1, 3, 5].map((at) => parseInt(dark(seeds.blue).slice(at, at + 2), 16));
        expect(bb).toBeGreaterThan(br);
    });

    it.each([
        ['red', seeds.red],
        ['blue', seeds.blue],
    ])('%s light keeps the brand fill', (_, seed) => {
        expect(computeOrisoPalette({ accentDark: seed }, 'light').tokens['--admin-control-active']).toBe(seed);
    });

    it('yellow light cannot keep its fill (1.6:1 on the card): it darkens until it reads', () => {
        const fill = computeOrisoPalette({ accentDark: seeds.yellow }, 'light').tokens['--admin-control-active'];
        expect(fill).not.toBe(seeds.yellow);
        expect(contrastRatio(fill, '#eae7e8')).toBeGreaterThanOrEqual(3);
    });
});

describe('field error text reads in every scheme (Support address, round 3)', () => {
    it.each(cases)('$brand $scheme $contrast: error >= 4.5:1 on every surface', (c) => {
        const { tokens } = computeOrisoPalette({ accentDark: c.seed }, c.scheme, c.contrast);
        const error = tokens['--admin-form-error'];
        SURFACES.map((name) => tokens[name] ?? (c.scheme === 'light' ? LIGHT_DEFAULTS[name] : undefined))
            .filter((surface): surface is string => Boolean(surface))
            .forEach((surface) =>
                expect(contrastRatio(error, surface), `${error} on ${surface}`).toBeGreaterThanOrEqual(4.5),
            );
    });

    it('light keeps the red it always had; dark no longer draws #cc0000 (2.44:1 on the card)', () => {
        expect(computeOrisoPalette({ accentDark: seeds.red }, 'light').tokens['--admin-form-error']).toBe('#cc0000');
        expect(computeOrisoPalette({ accentDark: seeds.red }, 'dark').tokens['--admin-form-error']).not.toBe('#cc0000');
    });
});
