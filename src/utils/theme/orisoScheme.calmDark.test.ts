import { describe, expect, it } from 'vite-plus/test';
import { contrastRatio } from '../contrastRatio';
import { computeOrisoPalette, type AdminContrast } from './orisoScheme';

// ORISO-Admin#1742: the default dark is the app's calm grey ladder (ORISO-Frontend#1134,
// `DARK_NEUTRAL_TONES`), dark + high keeps the deep one. Values read from the app on Dev.
const CALM = {
    '--m3-surface': '#1f1f20',
    '--m3-surface-container-lowest': '#1d1d1e',
    '--m3-surface-container-low': '#242424',
    '--m3-surface-container': '#282828',
    '--m3-surface-container-high': '#2e2e2f',
    '--m3-surface-container-highest': '#373738',
};
const DEEP = {
    '--m3-surface': '#131314',
    '--m3-surface-container-lowest': '#0e0e0f',
    '--m3-surface-container-low': '#1b1b1c',
    '--m3-surface-container': '#1f1f20',
    '--m3-surface-container-high': '#2a2a2b',
    '--m3-surface-container-highest': '#353535',
};
const platform = { primary: '#a5000a' };

describe('calm dark (ORISO-Admin#1742)', () => {
    it.each(['standard', 'medium'] as const)('uses the calm grey ladder of the app for dark + %s', (contrast) => {
        const { tokens } = computeOrisoPalette(platform, 'dark', contrast);
        expect(tokens).toMatchObject(CALM);
        expect(tokens['--admin-workspace-background']).toBe(CALM['--m3-surface']);
        expect(tokens['--admin-form-card-surface']).toBe(CALM['--m3-surface-container-high']);
    });

    it('takes the deep surface for dark + high, flat (contrast layer), so high contrast looks different', () => {
        const { tokens } = computeOrisoPalette(platform, 'dark', 'high');
        Object.keys(DEEP).forEach((role) => expect(tokens[role], role).toBe(DEEP['--m3-surface']));
        expect(tokens['--admin-workspace-background']).toBe(DEEP['--m3-surface']);
        expect(tokens['--m3-on-surface']).toBe('#ffffff');
    });

    it('leaves light untouched', () => {
        expect(computeOrisoPalette(platform, 'light').tokens['--m3-surface']).toBe('#fcf9f9');
    });

    const minimum: Record<AdminContrast, number> = { standard: 4.5, medium: 5.5, high: 7 };
    const inkPairs: [string, string][] = [
        ['--m3-on-surface', '--admin-workspace-background'],
        ['--m3-on-surface', '--admin-form-card-surface'],
        ['--m3-on-surface-variant', '--admin-form-card-surface'],
        ['--admin-form-label-text', '--admin-form-card-surface'],
        ['--admin-form-field-text', '--admin-field-surface'],
        ['--admin-table-text', '--admin-table-surface'],
        ['--admin-table-header-text', '--admin-table-header-surface'],
        ['--admin-search-text', '--admin-search-surface'],
        ['--oriso-primary-text', '--admin-form-card-surface'],
        ['--oriso-primary-text', '--admin-workspace-background'],
    ];

    it.each(['#a5000a', '#0b66c3', '#f2c200', '#2e7d32'])('keeps every dark ink pair readable for %s', (primary) => {
        (['standard', 'medium', 'high'] as const).forEach((contrast) => {
            const { tokens } = computeOrisoPalette({ primary }, 'dark', contrast);
            inkPairs.forEach(([ink, fill]) => {
                expect(
                    contrastRatio(tokens[ink], tokens[fill]),
                    `${primary} ${contrast}: ${ink} on ${fill}`,
                ).toBeGreaterThanOrEqual(minimum[contrast]);
            });
        });
    });
});
