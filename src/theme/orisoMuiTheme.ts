import { alpha, createTheme, type Theme } from '@mui/material/styles';

import { computeOrisoPalette, readableOn, type AdminContrast } from '../utils/theme/orisoScheme';
import type { TenantSeeds } from '../utils/themeSeeds';

/**
 * Material UI v9 theme for the ORISO admin panel, built per scheme from the same engine as the
 * CSS tokens and the antd theme (`computeOrisoPalette`).
 *
 * Before ORISO-Admin#1685 this was one static light theme (navy primary, no `palette.mode`), so
 * every MUI field, label and icon stayed light-scheme black inside the dark Admin (1.05:1), and
 * MUI outside a provider fell back to MUI blue #1976d2. Now:
 * - `palette.mode` follows the scheme;
 * - text, divider, action and background come from the scheme's on-surface / outline / surface roles;
 * - `primary.main` is the legible brand ink (`--oriso-primary-text`), never the raw fill: MUI draws
 *   primary as label, focus outline and icon colour, where a yellow brand would be 1.9:1;
 * - `contrastText` is the ink that reads on that colour.
 */
export interface OrisoMuiThemeOptions {
    seeds?: TenantSeeds;
    scheme?: 'light' | 'dark';
    contrast?: AdminContrast;
}

export const buildOrisoMuiTheme = ({
    seeds = {},
    scheme = 'light',
    contrast = 'standard',
}: OrisoMuiThemeOptions = {}): Theme => {
    const { tokens } = computeOrisoPalette(seeds, scheme, contrast);
    const t = (name: string, fallback: string) => tokens[name] ?? fallback;

    const onSurface = t('--m3-on-surface', '#1a1c1e');
    const onSurfaceVariant = t('--m3-on-surface-variant', '#444748');
    const outline = t('--m3-outline', '#747878');
    const brandInk = t('--oriso-primary-text', t('--m3-primary', '#a5000a'));
    const secondary = t('--m3-secondary', '#4c555f');
    const error = t('--admin-form-error', t('--m3-error', '#b1005e'));

    return createTheme({
        shape: {
            borderRadius: 4,
        },
        palette: {
            mode: scheme,
            primary: { main: brandInk, contrastText: readableOn(brandInk) },
            secondary: { main: secondary, contrastText: t('--m3-on-secondary', readableOn(secondary)) },
            error: { main: error, contrastText: readableOn(error) },
            text: {
                primary: onSurface,
                secondary: onSurfaceVariant,
                disabled: alpha(onSurface, 0.38),
            },
            divider: t('--m3-outline-variant', '#c4c7c8'),
            background: {
                default: t('--m3-surface', '#fcf9f9'),
                paper: t('--m3-surface-container-low', '#f7f3f4'),
            },
            action: {
                active: onSurfaceVariant,
                hover: alpha(onSurface, 0.08),
                selected: alpha(onSurface, 0.12),
                focus: alpha(onSurface, 0.12),
                disabled: alpha(onSurface, 0.38),
                disabledBackground: alpha(onSurface, 0.12),
            },
        },
        typography: {
            fontFamily: 'Inter Variable, Inter, Arial, sans-serif',
        },
        components: {
            MuiOutlinedInput: {
                styleOverrides: {
                    notchedOutline: {
                        borderColor: outline,
                    },
                },
            },
        },
    });
};

/** The light theme with the ORISO seed: for surfaces rendered outside the Admin display (sign-in). */
export const orisoMuiTheme = buildOrisoMuiTheme();

export default orisoMuiTheme;
