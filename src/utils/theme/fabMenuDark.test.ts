import { describe, expect, it } from 'vite-plus/test';
import { contrastRatio } from '../contrastRatio';
import { lightnessOf } from './neutralTone';
import { computeOrisoPalette } from './orisoScheme';

/** `color-mix(in srgb, ink 8%, fill)`, the focus state of a pill in m3FabMenu.module.scss. */
const focusLayer = (ink: string, fill: string) =>
    `#${[1, 3, 5]
        .map((at) =>
            Math.round(parseInt(ink.slice(at, at + 2), 16) * 0.08 + parseInt(fill.slice(at, at + 2), 16) * 0.92)
                .toString(16)
                .padStart(2, '0'),
        )
        .join('')}`;

const FAB_TOKENS = [
    '--admin-fab-menu-surface',
    '--admin-fab-menu-on-surface',
    '--admin-fab-menu-neutral-surface',
    '--admin-fab-menu-on-neutral-surface',
];

describe('FAB menu pills on a dark workspace', () => {
    it('leaves light untouched so its pills keep the shared roles', () => {
        const { tokens } = computeOrisoPalette({}, 'light');
        FAB_TOKENS.forEach((name) => expect(tokens[name]).toBeUndefined());
    });

    it.each([
        ['default red', {}],
        ['yellow brand', { accentDark: '#f5c400' }],
        ['blue brand', { accentDark: '#0050b3' }],
        ['grey brand', { accentDark: '#777777' }],
    ])('paints dark pills with light, readable labels (%s)', (_name, seeds) => {
        (['standard', 'medium', 'high'] as const).forEach((contrast) => {
            const { tokens } = computeOrisoPalette(seeds, 'dark', contrast);
            const threshold = { standard: 4.5, medium: 5.5, high: 7 }[contrast];
            const surface = tokens['--admin-fab-menu-surface'];
            const neutral = tokens['--admin-fab-menu-neutral-surface'];

            expect(lightnessOf(surface)).toBeLessThan(40);
            expect(lightnessOf(neutral)).toBeLessThan(40);
            expect(contrastRatio(tokens['--admin-fab-menu-on-surface'], surface)).toBeGreaterThanOrEqual(threshold);
            expect(contrastRatio(tokens['--admin-fab-menu-on-neutral-surface'], neutral)).toBeGreaterThanOrEqual(
                threshold,
            );
            // Keyboard focus mixes 8% of the label into the fill; the label must still read there.
            [
                [tokens['--admin-fab-menu-on-surface'], surface],
                [tokens['--admin-fab-menu-on-neutral-surface'], neutral],
            ].forEach(([ink, fill]) => {
                expect(contrastRatio(ink, focusLayer(ink, fill))).toBeGreaterThanOrEqual(threshold);
            });
        });
    });
});
