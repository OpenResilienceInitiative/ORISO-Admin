import { describe, expect, it } from 'vite-plus/test';

import { contrastRatio } from '../utils/contrastRatio';
import { computeOrisoPalette, type AdminContrast } from '../utils/theme/orisoScheme';
import { buildOrisoMuiTheme, orisoMuiTheme } from './orisoMuiTheme';

const MUI_DEFAULT_BLUE = '#1976d2';
const columns: Array<[string, 'light' | 'dark', AdminContrast, string]> = [
    ['light standard', 'light', 'standard', '#a5000a'],
    ['dark standard', 'dark', 'standard', '#a5000a'],
    ['dark high', 'dark', 'high', '#a5000a'],
    ['light yellow', 'light', 'standard', '#f9a825'],
    ['dark yellow', 'dark', 'standard', '#f9a825'],
];

/** ORISO-Admin#1685: MUI follows the Admin scheme instead of staying light (1.05:1 in dark) or MUI blue. */
describe('buildOrisoMuiTheme', () => {
    it.each(columns)('%s: mode, text and divider come from the scheme', (_, scheme, contrast, seed) => {
        const seeds = { primary: seed, accentDark: seed };
        const { tokens } = computeOrisoPalette(seeds, scheme, contrast);
        const { palette } = buildOrisoMuiTheme({ seeds, scheme, contrast });

        expect(palette.mode).toBe(scheme);
        expect(palette.text.primary).toBe(tokens['--m3-on-surface']);
        expect(palette.text.secondary).toBe(tokens['--m3-on-surface-variant']);
        expect(palette.action.active).toBe(tokens['--m3-on-surface-variant']);
        expect(palette.divider).toBe(tokens['--m3-outline-variant']);
        expect(palette.background.paper).toBe(tokens['--m3-surface-container-low']);
    });

    it.each(columns)('%s: primary is the legible brand ink, >= 4.5:1 on the cards', (_, scheme, contrast, seed) => {
        const seeds = { primary: seed, accentDark: seed };
        const { tokens } = computeOrisoPalette(seeds, scheme, contrast);
        const { palette } = buildOrisoMuiTheme({ seeds, scheme, contrast });

        expect(palette.primary.main).toBe(tokens['--oriso-primary-text']);
        [tokens['--m3-surface'], tokens['--admin-form-card-surface']].filter(Boolean).forEach((surface) => {
            expect(contrastRatio(palette.primary.main, surface)).toBeGreaterThanOrEqual(4.5);
        });
        // A contained button reads too.
        expect(contrastRatio(palette.primary.contrastText, palette.primary.main)).toBeGreaterThanOrEqual(4.5);
    });

    it.each(columns)('%s: text and icons read on the surfaces (>= 4.5:1)', (_, scheme, contrast, seed) => {
        const seeds = { primary: seed, accentDark: seed };
        const { tokens } = computeOrisoPalette(seeds, scheme, contrast);
        const { palette } = buildOrisoMuiTheme({ seeds, scheme, contrast });
        [tokens['--m3-surface'], tokens['--m3-surface-container-high']].filter(Boolean).forEach((surface) => {
            expect(contrastRatio(palette.text.primary, surface)).toBeGreaterThanOrEqual(4.5);
            expect(contrastRatio(palette.action.active, surface)).toBeGreaterThanOrEqual(4.5);
        });
    });

    it('never falls back to MUI blue', () => {
        const themes = [
            orisoMuiTheme,
            ...columns.map(([, scheme, contrast, seed]) =>
                buildOrisoMuiTheme({ seeds: { primary: seed }, scheme, contrast }),
            ),
        ];
        themes.forEach(({ palette }) => {
            expect(
                [palette.primary.main, palette.secondary.main, palette.info.main].map((c) => c.toLowerCase()),
            ).not.toContain(MUI_DEFAULT_BLUE);
            expect(palette.primary.main.toLowerCase()).not.toBe(MUI_DEFAULT_BLUE);
        });
    });

    it('the static export is the light ORISO theme (sign-in and other surfaces outside the Admin display)', () => {
        expect(orisoMuiTheme.palette.mode).toBe('light');
        expect(orisoMuiTheme.palette.primary.main).toBe('#a5000a');
    });
});
