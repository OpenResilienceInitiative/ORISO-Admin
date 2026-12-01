import { describe, expect, it } from 'vite-plus/test';
import { contrastRatio } from '../contrastRatio';
import { computeOrisoPalette, FOCUS_RING_MIN_CONTRAST, type AdminContrast } from './orisoScheme';

/**
 * The keyboard focus ring follows the brand ink (Frank, round 3): a dark brand tone on light surfaces, a
 * light one on dark surfaces, like the Frontend's --oriso-focus-ring-color. It used to be #a5000a in every
 * scheme and brand (1.8:1 on the dark card).
 */
const WORKSPACE_SURFACES = [
    '--admin-workspace-background',
    '--admin-form-card-surface',
    '--admin-field-surface',
    '--admin-field-surface-hover',
    '--m3-surface',
    '--m3-surface-container',
    '--m3-surface-container-high',
];
// Light never writes some of these: the static app.css values apply there.
const LIGHT_DEFAULTS: Record<string, string> = {
    '--admin-form-card-surface': '#eae7e8',
    '--admin-field-surface': '#ffffff',
    '--admin-field-surface-hover': '#f7f3f4',
};

const ringAndSurfaces = (seed: string, scheme: 'light' | 'dark', contrast: AdminContrast) => {
    const { tokens } = computeOrisoPalette({ accentDark: seed }, scheme, contrast);
    const surfaces = WORKSPACE_SURFACES.map((name) => [
        name,
        tokens[name] ?? (scheme === 'light' ? LIGHT_DEFAULTS[name] : undefined),
    ]).filter((entry): entry is [string, string] => Boolean(entry[1]));
    return { ring: tokens['--admin-focus-ring-color'], surfaces, tokens };
};

describe('focus ring follows the brand ink', () => {
    const seeds = { red: '#a5000a', yellow: '#f9a825', blue: '#1565c0' };
    const cases = Object.entries(seeds).flatMap(([brand, seed]) =>
        (['light', 'dark'] as const).flatMap((scheme) =>
            (['standard', 'medium', 'high'] as const).map((contrast) => ({ brand, seed, scheme, contrast })),
        ),
    );

    it.each(cases)('$brand $scheme $contrast: ring >= 3:1 on every workspace surface', ({ seed, scheme, contrast }) => {
        const { ring, surfaces } = ringAndSurfaces(seed, scheme, contrast);
        expect(ring).toMatch(/^#[0-9a-f]{6}$/i);
        expect(surfaces.length).toBeGreaterThanOrEqual(3);
        surfaces.forEach(([name, surface]) => {
            expect(contrastRatio(ring, surface), `${ring} on ${name} ${surface}`).toBeGreaterThanOrEqual(
                FOCUS_RING_MIN_CONTRAST,
            );
        });
    });

    it.each(cases)('$brand $scheme $contrast: ring is the legible brand ink', ({ seed, scheme, contrast }) => {
        const { ring, tokens } = ringAndSurfaces(seed, scheme, contrast);
        expect(ring).toBe(tokens['--oriso-primary-text']);
    });

    it.each([
        ['yellow', seeds.yellow],
        ['blue', seeds.blue],
    ])('%s: a dark tone on light and a light tone on dark, never the fixed red', (_, seed) => {
        const light = ringAndSurfaces(seed, 'light', 'standard').ring;
        const dark = ringAndSurfaces(seed, 'dark', 'standard').ring;
        expect(light).not.toBe('#a5000a');
        expect(dark).not.toBe('#a5000a');
        // Inverse logic: the dark-scheme ring is lighter than white-on-it, the light one darker than black-on-it.
        expect(contrastRatio(light, '#ffffff')).toBeGreaterThan(contrastRatio(light, '#000000'));
        expect(contrastRatio(dark, '#000000')).toBeGreaterThan(contrastRatio(dark, '#ffffff'));
    });

    it('keeps the default red ring unchanged in light', () => {
        expect(ringAndSurfaces('#a5000a', 'light', 'standard').ring).toBe('#a5000a');
    });

    it.each(Object.values(seeds))('writes an always-light-surface ring for %s that reads on white', (seed) => {
        (['light', 'dark', 'inverted'] as const).forEach((scheme) => {
            const { tokens } = computeOrisoPalette({ accentDark: seed }, scheme);
            expect(contrastRatio(tokens['--admin-focus-ring-on-light'], '#ffffff')).toBeGreaterThanOrEqual(3);
        });
    });
});
