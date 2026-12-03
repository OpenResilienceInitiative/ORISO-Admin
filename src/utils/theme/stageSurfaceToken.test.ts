import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { computeOrisoPalette } from './orisoScheme';
import { contrastRatio } from '../contrastRatio';

const appCss = readFileSync(resolve(__dirname, '../../app.css'), 'utf8');
const protectedLayout = readFileSync(resolve(__dirname, '../../styles/components/protectedLayout.less'), 'utf8');
const stage = readFileSync(resolve(__dirname, '../../styles/components/stage.less'), 'utf8');

const staticToken = (name: string): string | undefined =>
    appCss.match(new RegExp(`^\\s*${name}:\\s*([^;]+);`, 'm'))?.[1]?.trim();

const DEFAULT_SEED = { accentDark: '#a5000a', primary: '#a5000a' };

const SEEDS = ['#a5000a', '#ffd400', '#1c6b3a', '#b4ddee', '#2b5797', '#000000', '#ffffff'];

/**
 * The stage surface (desktop sidebar + public sign-in panel) and the rose active pill.
 *
 * The stage follows the platform brand with the Frontend engine's rules (ORISO-Frontend#1134 /
 * #2618): light keeps the exact brand colour with an automatic black/white label, dark uses the
 * brand made darker. It replaced the fixed brown #281715, which belonged to no brand.
 *
 * Figma still wins on the rose pill (`#FFE2DE`): it lands on `primary-container`, never on the
 * `on-*` foreground, which in this codebase is the readable colour computed by `readableOn()`.
 */
describe('shared stage-surface and active-pill tokens', () => {
    it('defines the stage colour as a named static token for the default seed', () => {
        expect(staticToken('--admin-stage-surface')).toBe('#a5000a');
        expect(staticToken('--admin-stage-on-surface')).toBe('#ffffff');
        expect(appCss).not.toMatch(/:\s*#281715/i);
    });

    it('leaves no component hardcoding a stage colour', () => {
        expect(protectedLayout).not.toMatch(/#281715|#e7effc|231 239 252/i);
        expect(protectedLayout).toMatch(/background-color:\s*var\(--admin-stage-surface/);
        expect(stage).not.toMatch(/#281715/i);
    });

    it('resolves the sidebar and the public stage panel to the SAME token', () => {
        expect(stage).toMatch(/background-color:\s*var\(--admin-stage-surface/);
    });

    it('fills the light stage with the exact brand colour', () => {
        SEEDS.forEach((seed) => {
            expect(
                computeOrisoPalette({ accentDark: seed, primary: seed }, 'light').tokens['--admin-stage-surface'],
            ).toBe(seed);
        });
    });

    it('darkens the brand for the dark stage and keeps its hue family', () => {
        const dark = computeOrisoPalette(DEFAULT_SEED, 'dark').tokens['--admin-stage-surface'];
        expect(dark).not.toBe('#a5000a');
        expect(contrastRatio(dark, '#000000')).toBeLessThan(contrastRatio('#a5000a', '#000000'));
        expect(parseInt(dark.slice(1, 3), 16)).toBeGreaterThan(parseInt(dark.slice(3, 5), 16));
    });

    it('keeps every stage label readable for any seed, scheme and contrast level', () => {
        const levels = { standard: 4.5, medium: 5.5, high: 7 } as const;
        SEEDS.forEach((seed) => {
            (['light', 'dark'] as const).forEach((scheme) => {
                (Object.keys(levels) as Array<keyof typeof levels>).forEach((level) => {
                    const t = computeOrisoPalette({ accentDark: seed, primary: seed }, scheme, level).tokens;
                    const surface = t['--admin-stage-surface'];
                    expect(contrastRatio(t['--admin-stage-on-surface'], surface)).toBeGreaterThanOrEqual(levels[level]);
                    expect(contrastRatio(t['--admin-stage-on-surface-muted'], surface)).toBeGreaterThanOrEqual(
                        levels[level],
                    );
                });
            });
        });
    });

    it('keeps the stage label readable on the hovered sidebar item, too', () => {
        const levels = { standard: 4.5, medium: 5.5, high: 7 } as const;
        [...SEEDS, '#777777', '#bb5555'].forEach((seed) => {
            (['light', 'dark'] as const).forEach((scheme) => {
                (Object.keys(levels) as Array<keyof typeof levels>).forEach((level) => {
                    const t = computeOrisoPalette({ accentDark: seed, primary: seed }, scheme, level).tokens;
                    expect(
                        contrastRatio(t['--admin-stage-on-surface'], t['--admin-stage-hover-layer']),
                    ).toBeGreaterThanOrEqual(levels[level]);
                });
            });
        });
        expect(computeOrisoPalette(DEFAULT_SEED, 'light').tokens['--admin-stage-hover-layer']).toBe(
            staticToken('--admin-stage-hover-layer'),
        );
    });

    it('puts the Figma rose on the primary-container SURFACE, statically and computed', () => {
        expect(staticToken('--m3-primary-container')).toBe('#ffe2de');
        expect(computeOrisoPalette(DEFAULT_SEED, 'light').tokens['--m3-primary-container']).toBe('#ffe2de');
    });

    it('never puts the rose on the on-* foreground, so nothing renders rose on rose', () => {
        const onContainer = staticToken('--m3-on-primary-container') ?? '';
        const computed = computeOrisoPalette(DEFAULT_SEED, 'light').tokens;

        expect(onContainer.toLowerCase()).not.toBe('#ffe2de');
        expect(contrastRatio('#ffe2de', onContainer)).toBeGreaterThanOrEqual(4.5);
        expect(
            contrastRatio(computed['--m3-primary-container'], computed['--m3-on-primary-container']),
        ).toBeGreaterThanOrEqual(4.5);
    });
});
