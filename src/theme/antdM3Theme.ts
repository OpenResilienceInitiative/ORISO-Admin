import { theme as antdTheme, type ThemeConfig } from 'antd';

import { computeOrisoPalette, type AdminContrast, type OrisoSchemeName } from '../utils/theme/orisoScheme';
import type { TenantSeeds } from '../utils/themeSeeds';

/**
 * Bridges the M3/OrisoScheme design tokens into antd's ConfigProvider theme.
 *
 * Historically antd was themed with three hard-coded values (`colorPrimary
 * #273270`, `colorLink #273270`, `borderRadius 4`) that had nothing to do with
 * the Material-3 palette used by the SCSS modules, the MUI surfaces and the
 * Figma design. That is why antd components rendered blue while the rest of the
 * admin was muted-red M3. This module derives a full antd token set from the
 * same `computeOrisoPalette` source so every antd component inherits the M3
 * colours, radii and typography without any per-component restyling.
 */

// M3 body/medium is the admin's default text size; Inter is the M3 body face,
// Roboto the title face (see Figma variable defs). The loaded @font-face in
// Fonts.less is registered as 'Inter Variable', so it MUST lead the stack —
// requesting bare 'Inter' (not a loaded face) silently fell back to the system
// font on every antd-rendered surface (card titles, inputs).
const M3_FONT_FAMILY =
    "'Inter Variable', 'Inter', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

// M3 corner radii. Cards/sheets use the large radius, controls the base one.
const M3_RADIUS = 8;
const M3_RADIUS_LG = 16;
const M3_RADIUS_SM = 4;

// M3 control size (also satisfies the WCAG 2.2 "target size" minimum far more
// comfortably than antd's default 32px control height).
const M3_CONTROL_HEIGHT = 40;

export interface AdminAntdThemeOptions {
    seeds?: TenantSeeds;
    scheme?: OrisoSchemeName;
    textScale?: number;
    contrast?: AdminContrast;
}

/**
 * Build the antd {@link ThemeConfig} for the admin panel from the M3 palette.
 *
 * @param options.seeds  Tenant colour seeds; defaults to the platform seed
 *                        (`#A5000A`) when omitted.
 * @param options.scheme `'light'` (default) or `'inverted'` for the dark surface.
 */
export const buildAdminAntdTheme = ({
    seeds,
    scheme = 'light',
    textScale = 1,
    contrast = 'standard',
}: AdminAntdThemeOptions = {}): ThemeConfig => {
    const { tokens } = computeOrisoPalette(seeds ?? {}, scheme, contrast);
    const t = (name: string, fallback: string) => tokens[name] ?? fallback;

    // Field anatomy tokens (#313) — the same `--admin-field-*` values that
    // applyAdminTheme writes to :root, so raw antd fields and the SCSS-module
    // fields share one source of truth.
    const primary = t('--m3-primary', '#a5000a');
    const fieldFocus = t('--admin-field-focus', primary);
    // Links are brand text: the legible ink, not the fill (yellow #f9a825 as a link on paper is 1.9:1).
    const link = t('--admin-link-text', t('--oriso-primary-text', primary));
    const fieldSurface = t('--admin-field-surface', '#fcf9f9');
    const fieldOutline = t('--admin-field-outline', '#c4c7c8');
    const fieldSurfaceHover = t('--admin-field-surface-hover', '#f6f3f3');
    const fieldSelectedSurface = t('--admin-field-selected-surface', '#ffdad5');
    const fieldSelectedText = t('--admin-field-selected-text', '#930008');
    // Active controls (radio, checkbox, switch): brand fill in light, the brand's light accent in dark, >= 3:1.
    const controlActive = t('--admin-control-active', primary);
    const onControlActive = t('--admin-on-control-active', t('--m3-on-primary', '#ffffff'));

    return {
        algorithm: scheme === 'light' ? antdTheme.defaultAlgorithm : antdTheme.darkAlgorithm,
        token: {
            // Brand + semantic colours, straight from the M3 scheme.
            colorPrimary: primary,
            colorLink: link,
            colorInfo: primary,
            // Derived "primary text" (links in alerts, active items) is brand text, not the fill.
            colorPrimaryText: link,
            colorPrimaryTextHover: link,
            colorPrimaryTextActive: link,
            colorError: t('--m3-error', '#b1005e'),
            colorWarning: t('--m3-warning', '#410001'),
            // Surfaces + text.
            colorTextBase: t('--m3-on-surface', '#1a1c1e'),
            ...(tokens['--admin-link-text'] && {
                colorLinkHover: link,
                colorLinkActive: link,
                colorText: tokens['--m3-on-surface'],
                colorTextSecondary: tokens['--m3-on-surface-variant'],
            }),
            // antd derives placeholder and icon ink as 25-45 % of the text colour: 1.7:1 (select placeholder,
            // modal close) in light and dark. They are words and controls, so they take the variant ink.
            colorTextPlaceholder: t('--m3-on-surface-variant', '#444748'),
            colorIcon: t('--m3-on-surface-variant', '#444748'),
            colorIconHover: t('--m3-on-surface', '#1a1c1e'),
            colorBgBase: t('--m3-surface', '#fcf9f9'),
            colorBgContainer: t('--m3-surface-container-low', '#f7f3f4'),
            colorBgElevated: t('--m3-surface-container', '#f0edee'),
            colorBorder: fieldOutline,
            colorBorderSecondary: t('--m3-outline-variant', '#c4c7c8'),
            // Tonal selection (#313): selected dropdown/menu items are lit with
            // the light primary-container tonal instead of a grey wash.
            controlItemBgActive: fieldSelectedSurface,
            controlItemBgHover: fieldSurfaceHover,
            // M3 shape scale.
            borderRadius: M3_RADIUS,
            borderRadiusLG: M3_RADIUS_LG,
            borderRadiusSM: M3_RADIUS_SM,
            // M3 typography.
            fontFamily: M3_FONT_FAMILY,
            fontSize: 14 * textScale,
            // M3 sizing (+ WCAG 2.2 target size headroom).
            // Controls grow with the personal text size (ORISO-Admin#1742), so a 200 % label still fits.
            controlHeight: Math.round(M3_CONTROL_HEIGHT * textScale),
        },
        components: {
            // A brand fill carries its own ink. Dark primary is the pale accent, so antd's fixed white label sank
            // to 1.7:1 ("Back to homepage" on the topics empty state); a yellow brand in light does the same.
            // On the platform red in light, --m3-on-primary is white, so that case renders unchanged.
            Button: {
                primaryColor: t('--m3-on-primary', '#ffffff'),
                dangerColor: t('--m3-on-error', '#ffffff'),
            },
            // antd draws these active states as primary-coloured text, where a yellow brand reads 1.8:1
            // (active page "1" in the logs, ORISO-Admin#1685). Brand text takes the legible brand ink.
            Pagination: { itemActiveColor: link, itemActiveColorHover: link },
            Tabs: { itemSelectedColor: link, itemActiveColor: link, itemHoverColor: link, inkBarColor: link },
            Menu: { itemSelectedColor: link },
            // Every tooltip is solid black with white text, whatever the tenant theme (#1299).
            Tooltip: {
                colorBgSpotlight: '#000000',
                colorTextLightSolid: '#ffffff',
            },
            // antd's Layout component keeps its own dark-navy defaults
            // (headerBg/footerBg) independent of the global token set above,
            // so without this override SiteHeader/SiteFooter render near-black
            // text on a dark background (see #276).
            Layout: {
                headerBg: t('--m3-surface-container-lowest', '#ffffff'),
                headerColor: t('--m3-on-surface', '#1a1c1e'),
                footerBg: t('--m3-surface-container-lowest', '#ffffff'),
                siderBg: t('--m3-surface-container-low', '#f7f3f4'),
            },
            // Field anatomy (#313): field surfaces sit one step lighter than the
            // workspace background, focus is a primary-coloured outline, and
            // selected options get the light tonal treatment.
            Input: {
                colorBgContainer: fieldSurface,
                hoverBg: fieldSurfaceHover,
                activeBg: fieldSurface,
                hoverBorderColor: fieldFocus,
                activeBorderColor: fieldFocus,
            },
            InputNumber: {
                colorBgContainer: fieldSurface,
                hoverBg: fieldSurfaceHover,
                activeBg: fieldSurface,
                hoverBorderColor: fieldFocus,
                activeBorderColor: fieldFocus,
            },
            Radio: { colorPrimary: controlActive, colorPrimaryHover: controlActive, colorWhite: onControlActive },
            Checkbox: { colorPrimary: controlActive, colorPrimaryHover: controlActive, colorWhite: onControlActive },
            Switch: { colorPrimary: controlActive, colorPrimaryHover: controlActive },
            Select: {
                // The open/close arrow (and clear icon): antd's 25 % quaternary text read 1.7:1.
                colorTextQuaternary: t('--m3-on-surface-variant', '#444748'),
                selectorBg: fieldSurface,
                hoverBorderColor: fieldFocus,
                activeBorderColor: fieldFocus,
                optionActiveBg: fieldSurfaceHover,
                optionSelectedBg: fieldSelectedSurface,
                optionSelectedColor: fieldSelectedText,
            },
        },
    };
};
