import { describe, expect, it } from 'vite-plus/test';
import { contrastRatio } from '../contrastRatio';
import { lightnessOf } from './neutralTone';
import { computeOrisoPalette } from './orisoScheme';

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
        });
    });
});
