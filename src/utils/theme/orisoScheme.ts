import { getAccentDark, getAccentLight, getSignal, TenantSeeds } from '../themeSeeds';
import { brandSeedCannotYieldPalette } from './seedUsability';
import { contrastRatio } from '../contrastRatio';
import { brandTone, lightnessOf, toneOf } from './neutralTone';

export type OrisoSchemeName = 'light' | 'inverted' | 'dark';
export type AdminContrast = 'standard' | 'medium' | 'high';

/**
 * Angular hue distance (degrees) below which error and brand read as the same family.
 * Calibrated so the shipped pair — Caritas-Rot #a5000a and the system error #b1005e,
 * about 28° apart — does not warn: with 30 the editor warned on untouched defaults (#1374).
 */
export const SIGNAL_BRAND_HUE_MIN_DISTANCE = 25;

export interface OrisoPaletteResult {
    tokens: Record<string, string>;
    tooPale: boolean;
    /** True when a custom signal seed is too close in hue to the brand accent. */
    signalTooClose: boolean;
}

const normalizeHex = (value?: string): string | undefined => {
    if (!value) {
        return undefined;
    }
    const withHash = value.trim().startsWith('#') ? value.trim() : `#${value.trim()}`;
    if (/^#[0-9a-f]{3}$/i.test(withHash)) {
        return `#${withHash[1]}${withHash[1]}${withHash[2]}${withHash[2]}${withHash[3]}${withHash[3]}`.toLowerCase();
    }
    return /^#[0-9a-f]{6}$/i.test(withHash) ? withHash.toLowerCase() : undefined;
};

const hexToRgb = (hex: string) => ({
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
});

const rgbToHex = (r: number, g: number, b: number) =>
    `#${[r, g, b]
        .map((value) =>
            Math.max(0, Math.min(255, Math.round(value)))
                .toString(16)
                .padStart(2, '0'),
        )
        .join('')}`;

const mix = (a: string, b: string, amount: number) => {
    const start = hexToRgb(a);
    const end = hexToRgb(b);
    return rgbToHex(
        start.r + (end.r - start.r) * amount,
        start.g + (end.g - start.g) * amount,
        start.b + (end.b - start.b) * amount,
    );
};

/**
 * The brand tone, moved towards black (on a light background) or white (on a
 * dark one) in small steps until it reaches `target` contrast (ORISO-Admin#1322).
 * Keeps the hue as long as possible instead of jumping to black or white; the
 * default seed already passes and comes back unchanged.
 */
const keepReadableOn = (foreground: string, background: string | string[], target = 4.5): string => {
    const fills = typeof background === 'string' ? [background] : background;
    const lowestContrast = (color: string) => Math.min(...fills.map((fill) => contrastRatio(color, fill)));
    const towards = lowestContrast('#000000') >= lowestContrast('#ffffff') ? '#000000' : '#ffffff';
    for (let step = 0; step <= 20; step += 1) {
        const candidate = step === 0 ? foreground : mix(foreground, towards, step / 20);
        if (lowestContrast(candidate) >= target) {
            return candidate;
        }
    }
    return towards;
};

const DEFAULT_ACCENT_DARK = '#a5000a';
/**
 * The primary seed the installation ships with, used wherever no platform or Träger primary is configured.
 * Seeds are mode-independent; only the palette derived from them changes per scheme.
 */
export const DEFAULT_PRIMARY_SEED = DEFAULT_ACCENT_DARK;
/** Default error/signal seed — matches Frontend `DEFAULT_SIGNAL.light.error`. */
const SYSTEM_ERROR = '#b1005e';

/** sRGB hex → hue degrees in [0, 360). Greys return 0. */
const hueDegrees = (hex: string): number => {
    const { r, g, b } = hexToRgb(hex);
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const delta = max - min;
    if (delta === 0) {
        return 0;
    }
    let hue = 0;
    if (max === rn) {
        hue = ((gn - bn) / delta) % 6;
    } else if (max === gn) {
        hue = (bn - rn) / delta + 2;
    } else {
        hue = (rn - gn) / delta + 4;
    }
    hue *= 60;
    return hue < 0 ? hue + 360 : hue;
};

/** Smallest angular distance between two hues (degrees). */
export const hueDistance = (hexA: string, hexB: string): number => {
    const delta = Math.abs(hueDegrees(hexA) - hueDegrees(hexB)) % 360;
    return Math.min(delta, 360 - delta);
};

/** Spread between the strongest and weakest RGB channel below which a colour reads as grey. */
const ACHROMATIC_SPREAD = 26;

/** Greys have no meaningful hue (`hueDegrees` returns 0, i.e. red). */
const isAchromatic = (hex: string): boolean => {
    const { r, g, b } = hexToRgb(hex);
    return Math.max(r, g, b) - Math.min(r, g, b) < ACHROMATIC_SPREAD;
};

export const signalTooCloseToBrand = (seeds: TenantSeeds): boolean => {
    const brand = normalizeHex(getAccentDark(seeds));
    const signal = normalizeHex(getSignal(seeds));
    if (!brand || !signal) {
        return false;
    }
    // A grey reads as hue 0 and would "match" every red brand; it is not the same colour family.
    if (isAchromatic(brand) !== isAchromatic(signal)) {
        return false;
    }
    return hueDistance(brand, signal) < SIGNAL_BRAND_HUE_MIN_DISTANCE;
};

const resolveErrorSeed = (seeds: TenantSeeds): string => normalizeHex(getSignal(seeds)) ?? SYSTEM_ERROR;

/**
 * The rose SURFACE of the active pill — Figma's `M3/sys/light/on-primary-container`
 * value (#594.13b: "Figma hat Vorrang"). It lands on `--m3-primary-container`
 * (and its `primary-fixed`/`admin-field-selected-surface` mirrors), never on
 * `--m3-on-primary-container`: `on-*` is the readable FOREGROUND here, computed
 * by {@link readableOn}. Must stay identical to `--m3-primary-container` in
 * src/app.css, which is the static fallback for exactly this seed.
 */
const DEFAULT_ACCENT_LIGHT = '#ffe2de';
/**
 * Ink on `--m3-primary-fixed` (the sidebar's active pill). #410001 on the default rose (Figma); every
 * other brand gets the same depth of ITS colour (the brand 60% towards black, the nav-indicator tone),
 * kept >= 4.5:1 on the pill. It used to be #410001 for every brand: dark red on a yellow or blue pill.
 */
const DEFAULT_ON_PRIMARY_FIXED = '#410001';
const onPrimaryFixed = (accentDark: string, fixed: string) =>
    keepReadableOn(
        accentDark === DEFAULT_ACCENT_DARK ? DEFAULT_ON_PRIMARY_FIXED : mix(accentDark, '#000000', 0.6),
        fixed,
    );
const DEFAULT_ACCENT_DIM = '#ffb4aa';
const DEFAULT_ACCENT_ACTION = '#cc1e1c';
/**
 * Active-indicator tone of the mobile bottom navigation for the default seed
 * #A5000A, taken 1:1 from Figma 56576:34607 ("Figma hat Vorrang"). Deep brand
 * red — not an alert/warning role (that Admin-only token was removed with #905).
 */
const DEFAULT_NAV_INDICATOR = '#410001';
/**
 * The stage: the desktop sidebar AND the public sign-in stage panel share one surface
 * (`--admin-stage-surface`), so app shell and public panel provably resolve to the same colour.
 *
 * It follows the platform brand with the Frontend engine's rules (ORISO-Frontend#1134 / #2618):
 *   light — the fill keeps the exact brand colour and gets an automatic black/white label;
 *   dark  — the brand made darker (tone <= 25, hue kept), with the brand's light accent (the
 *           Frontend's tone-90 ink) when that reads, else black/white (the Frontend's calm dark
 *           accent fill and stage).
 * Labels on it never drop below the contrast level's threshold (4.5, 5.5 or 7).
 * It replaces the fixed #281715 brown, which belonged to no brand and no rule.
 */
const DARK_STAGE_TONE = 25;
const STAGE_HOVER_LAYER = 0.14;
const STAGE_MUTED_MIX = 0.2;

const blackOrWhiteOn = (fill: string) =>
    contrastRatio('#ffffff', fill) >= contrastRatio('#000000', fill) ? '#ffffff' : '#000000';

/**
 * The hover fill of an inactive sidebar item keeps its label (`ink`) at `threshold`: the 14% step
 * towards the ink is shortened until the label still reads, down to the plain stage surface.
 */
const stageHoverLayer = (surface: string, ink: string, threshold: number): string => {
    for (let step = 0; step <= 14; step += 1) {
        const candidate = mix(surface, ink, STAGE_HOVER_LAYER * (1 - step / 14));
        if (contrastRatio(ink, candidate) >= threshold) {
            return candidate;
        }
    }
    return surface;
};

export const adminStageTokens = (
    brand: string,
    scheme: OrisoSchemeName,
    threshold = 4.5,
    lightAccent = mix(brand, '#ffffff', 0.84),
): Record<string, string> => {
    const base = scheme === 'light' ? brand : toneOf(brand, Math.min(lightnessOf(brand), DARK_STAGE_TONE));
    const preferred =
        scheme !== 'light' && contrastRatio(lightAccent, base) >= threshold ? lightAccent : blackOrWhiteOn(base);
    // Only when even black or white misses the threshold (a mid-tone brand under the personal
    // medium/high contrast level) the fill steps away from its label; standard keeps the brand.
    const surface = keepReadableOn(base, preferred, threshold);
    const ink = keepReadableOn(preferred, surface, threshold);

    return {
        '--admin-stage-surface': surface,
        '--admin-stage-on-surface': ink,
        '--admin-stage-on-surface-muted': keepReadableOn(mix(ink, surface, STAGE_MUTED_MIX), surface, threshold),
        '--admin-stage-hover-layer': stageHoverLayer(surface, ink, threshold),
    };
};

/**
 * Text, icons and strokes drawn IN the brand colour (`--oriso-primary-text`, ORISO-Frontend#2618).
 * Fills keep `--m3-primary`; the ink steps toward black (light) or white (dark) until it reads at
 * `threshold` on every surface it is drawn on. The default seed already passes and stays unchanged.
 */
// #e4e2e2: the search hover surface (`--admin-search-hover-surface`) that text buttons keep their brand ink on.
const LIGHT_TEXT_SURFACES = ['#ffffff', '#fcf9f9', '#f0edee', '#eae7e8', '#e4e2e2'];
const primaryTextTokens = (primary: string, surfaces: string[], threshold = 4.5) => {
    const text = keepReadableOn(primary, surfaces, threshold);
    const lighter = contrastRatio(text, '#000000') > contrastRatio(text, '#ffffff');
    return {
        '--oriso-primary-text': text,
        '--oriso-primary-text-hover': keepReadableOn(
            mix(text, lighter ? '#ffffff' : '#000000', 0.15),
            surfaces,
            threshold,
        ),
    };
};
export const DARK_TEXT = '#141c25';
const ADMIN_TABLE_TOKENS = {
    // M3 surface: tiles/dialogs (surface-container-high) sit on the lightest tier.
    '--admin-workspace-background': '#fcf9f9',
    // Pictures stay as drawn: tiles and dialogs keep their light surface in the inverted
    // scheme (see the surface tokens), and the drawings are dark ink. A dark workspace sets
    // PICTURE_FILTER_ON_DARK here together with its dark card surfaces, not before.
    '--admin-picture-filter': 'none',
    // Keep in lockstep with src/app.css — the search control sits on
    // `--m3-surface-container-high`, the same surface as the outlined fields.
    '--admin-search-surface': '#eae7e8',
    '--admin-search-text': '#444748',
    '--admin-search-placeholder': '#444748',
    '--admin-search-icon': '#444748',
    '--admin-search-hover-surface': '#e4e2e2',
    '--admin-table-surface': '#f6f3f3',
    '--admin-table-header-surface': '#e4e2e2',
    '--admin-table-row-hover-surface': '#f0edee',
    '--admin-table-footer-surface': '#e4e2e2',
    '--admin-table-border': '#eae7e8',
    '--admin-table-text': '#444748',
    '--admin-table-header-text': '#1b1b1c',
    '--admin-table-chip-surface': '#e4e2e2',
    '--admin-table-chip-border': '#c4c7c8',
    '--admin-table-chip-text': '#444748',
    '--admin-form-field-surface': '#fcf9f9',
    '--admin-form-card-surface': '#eae7e8',
    '--admin-form-label-text': '#444748',
};

/**
 * Tile pictures are dark pen drawings on a transparent ground. Set on a dark workspace
 * surface, this filter flips the strokes light (and turns the red accent back to red), so
 * the same picture reads there too. Nothing uses it yet: see `--admin-picture-filter` above.
 */
export const PICTURE_FILTER_ON_DARK = 'invert(1) hue-rotate(180deg)';

/**
 * Field anatomy tokens (#313): form-field surfaces sit one step LIGHTER than
 * the card surface (#eae7e8, surface-container-high tier) so
 * inputs read as raised instead of muddy, with a subtle outline-variant border.
 * Selection is an "illuminated" light primary-container tonal derived from the
 * tenant seed. `--admin-form-field-surface` above is the legacy alias consumed
 * by `--input-bg`/`--input-label-bg` and must never drift from
 * `--admin-field-surface`.
 */
const adminFieldTokens = (accentLight: string, onAccentLightVariant: string) => ({
    '--admin-field-surface': '#fcf9f9',
    '--admin-field-outline': '#c4c7c8',
    '--admin-field-surface-hover': '#f6f3f3',
    '--admin-field-selected-surface': accentLight,
    '--admin-field-selected-text': keepReadableOn(onAccentLightVariant, accentLight),
});

const defaultAccentTokens = (accentDark: string, explicitAccentLight?: string) => {
    if (!explicitAccentLight && accentDark === DEFAULT_ACCENT_DARK) {
        return {
            accentLight: DEFAULT_ACCENT_LIGHT,
            accentDim: DEFAULT_ACCENT_DIM,
            accentAction: DEFAULT_ACCENT_ACTION,
            onAccentLightVariant: '#930008',
            navIndicator: DEFAULT_NAV_INDICATOR,
        };
    }

    const accentLight = explicitAccentLight ?? mix(accentDark, '#ffffff', 0.84);

    return {
        accentLight,
        accentDim: mix(accentLight, accentDark, 0.16),
        accentAction: accentDark,
        onAccentLightVariant: mix(accentDark, '#000000', 0.12),
        // 0.6 towards black lands #a5000a on #420004 — i.e. the same tone the
        // default seed pins to DEFAULT_NAV_INDICATOR, so custom seeds stay in
        // the same depth register as Figma.
        navIndicator: mix(accentDark, '#000000', 0.6),
    };
};

/** Text colour the theme draws on `background`: the better of white and {@link DARK_TEXT}. */
export const readableOn = (background: string) =>
    contrastRatio(DARK_TEXT, background) >= contrastRatio('#ffffff', background) ? DARK_TEXT : '#ffffff';

/**
 * Mobile bottom-navigation active indicator (Figma 56576:34607): the deep brand
 * red 56×32 pill behind the selected destination's icon. It is a SURFACE, so
 * the icon on top is {@link readableOn} of it — never the other way round. Kept
 * as its own `--admin-*` pair instead of borrowing an M3 `on-*` role name,
 * because the M3 nav bar normally uses `secondary-container` here and ORISO
 * deliberately deviates. Static fallbacks live in src/app.css.
 */
const adminNavTokens = (navIndicator: string, containerTone: string) => ({
    '--admin-nav-indicator-surface': navIndicator,
    '--admin-nav-indicator-icon': readableOn(navIndicator),
    // The container tone drawn on the indicator (FAB menu): rose on deep red for the default seed;
    // a yellow brand in dark (light pill, yellow tone) is lifted until it reads.
    '--admin-nav-indicator-accent': keepReadableOn(containerTone, navIndicator),
});

/**
 * Status words on their tinted containers (antd preset tags): light tones, >= 7:1 on the dark card. Both
 * non-light schemes tint the containers from a dark `--m3-surface-container-low`, so both take them.
 */
const DARK_STATUS_INKS = {
    '--admin-status-success-text': '#7fd88f',
    '--admin-status-warning-text': '#ffb951',
};

const invertedTokens = (
    accentDark: string,
    accentLight: string,
    accentDim: string,
    onAccentLightVariant: string,
    errorSeed: string,
) => {
    const primary = accentLight;
    const primaryContainer = accentDark;
    const action = mix(accentLight, '#ffffff', 0.1);
    // Softened error for dark surfaces — same seed as light, lifted toward white.
    const error = errorSeed === SYSTEM_ERROR ? '#ffb1c8' : mix(errorSeed, '#ffffff', 0.35);
    const errorContainer = mix(errorSeed, '#000000', 0.35);

    return {
        ...ADMIN_TABLE_TOKENS,
        ...adminFieldTokens(accentLight, onAccentLightVariant),
        // Inverted scheme flips the indicator to the LIGHT accent: the deep red
        // pill of the light scheme would vanish against the dark surface.
        ...adminNavTokens(accentLight, primaryContainer),
        '--m3-primary': primary,
        '--m3-on-primary': readableOn(primary),
        '--m3-primary-container': primaryContainer,
        '--m3-on-primary-container': readableOn(primaryContainer),
        '--admin-accent-on-container': keepReadableOn(primary, primaryContainer),
        '--m3-primary-fixed': accentLight,
        '--m3-on-primary-fixed': onPrimaryFixed(accentDark, accentLight),
        '--m3-primary-fixed-dim': accentDim,
        '--m3-on-primary-fixed-variant': keepReadableOn(onAccentLightVariant, accentLight),
        '--m3-secondary': '#cbd6e2',
        '--m3-on-secondary': DARK_TEXT,
        '--m3-secondary-container': '#39414b',
        '--m3-on-secondary-container': '#e7effc',
        '--m3-error': error,
        '--m3-on-error': readableOn(error),
        '--m3-error-container': errorContainer,
        '--m3-on-error-container': readableOn(errorContainer),
        // Count badges ("Centres without a contact person"): on a dark card the deep error container
        // sank in (1.9:1); dark takes the light error tone with its own ink, as the Frontend's dark accents.
        '--admin-alert-badge-surface': error,
        '--admin-alert-badge-on-surface': readableOn(error),
        '--m3-surface': '#303030',
        '--m3-on-surface': '#f4eff0',
        '--m3-surface-container-lowest': '#252324',
        '--m3-surface-container-low': '#383637',
        '--m3-surface-container': '#3d3b3c',
        '--m3-surface-container-high': '#474545',
        '--m3-surface-container-highest': '#514f50',
        '--m3-on-surface-variant': '#d0c4c7',
        '--m3-surface-variant': '#494647',
        '--m3-outline': '#9a9295',
        '--m3-outline-variant': '#4d484a',
        '--m3-background': '#303030',
        '--m3-inverse-surface': '#fcf9f9',
        '--m3-inverse-on-surface': '#1a1c1e',
        // Dark scheme: the inverse roles are the light scheme's, so the snackbar action keeps the brand red.
        '--m3-inverse-primary': keepReadableOn(accentDark, '#fcf9f9'),
        '--m3-success-container': '#39414b',
        '--m3-on-success-container': '#e7effc',
        '--m3-success-action': keepReadableOn(primary, '#39414b'),
        // The tertiary container stays light in the dark scheme, so the warning snackbar has its own dark pair.
        '--m3-warning-container': '#5a3a36',
        '--m3-on-warning-container': '#ffdad6',
        '--m3-warning-action': keepReadableOn(primary, '#5a3a36'),
        '--oriso-app-accent': primary,
        '--oriso-app-accent-dark': accentDark,
        '--oriso-app-accent-light': accentLight,
        '--oriso-app-on-accent': readableOn(primary),
        '--oriso-app-accent-container': primaryContainer,
        '--oriso-app-chat-surface': '#ffffff',
        '--oriso-app-action': action,
        '--oriso-app-on-action': readableOn(action),
        ...DARK_STATUS_INKS,
    };
};

export interface DarkSurfaceLadder {
    surface: string;
    lowest: string;
    low: string;
    container: string;
    high: string;
    highest: string;
}

/**
 * Dark surfaces, the same two ladders as the app (ORISO-Frontend#1134, `DARK_NEUTRAL_TONES` and
 * `DARK_DEEP_NEUTRAL_TONES`). The default dark is calm grey (tones 11-23): the M3 baseline near-black
 * read like a high-contrast mode (ORISO-Admin#1742). Dark + high keeps the deep ladder (tones 4-22), so
 * the high level is visibly different and not only whiter ink.
 */
export const DARK_SURFACE_LADDERS: Record<'calm' | 'deep', DarkSurfaceLadder> = {
    calm: {
        surface: '#1f1f20',
        lowest: '#1d1d1e',
        low: '#242424',
        container: '#282828',
        high: '#2e2e2f',
        highest: '#373738',
    },
    deep: {
        surface: '#131314',
        lowest: '#0e0e0f',
        low: '#1b1b1c',
        container: '#1f1f20',
        high: '#2a2a2b',
        highest: '#353535',
    },
};

export const darkSurfaceLadder = (contrast: AdminContrast = 'standard'): DarkSurfaceLadder =>
    DARK_SURFACE_LADDERS[contrast === 'high' ? 'deep' : 'calm'];
const darkInk = '#e4e2e2';
const darkMuted = '#c4c7c8';
const darkOutline = '#8e9192';
const darkDivider = '#444748';

/**
 * Text that keeps its legacy light colour (e.g. #1b1b1c, #273270, #63636a) reads
 * `var(--admin-scheme-on-surface[-variant], <that literal>)` (borders: `--admin-scheme-outline`).
 * Only the dark scheme writes these, so light renders exactly as before and dark gets the on-surface roles.
 */
const personalDarkSurfaceTokens = (ladder: DarkSurfaceLadder) => ({
    '--admin-scheme-on-surface': darkInk,
    '--admin-scheme-on-surface-variant': darkMuted,
    '--admin-scheme-outline': darkOutline,
    '--m3-surface': ladder.surface,
    '--m3-background': ladder.surface,
    '--m3-on-surface': darkInk,
    '--m3-surface-container-lowest': ladder.lowest,
    '--m3-surface-container-low': ladder.low,
    '--m3-surface-container': ladder.container,
    '--m3-surface-container-high': ladder.high,
    '--m3-surface-container-highest': ladder.highest,
    '--m3-on-surface-variant': darkMuted,
    '--m3-outline': darkOutline,
    '--m3-outline-variant': darkDivider,
    '--m3-surface-variant': darkDivider,
    '--admin-workspace-background': ladder.surface,
    '--admin-picture-filter': PICTURE_FILTER_ON_DARK,
    '--admin-search-surface': ladder.high,
    '--admin-search-text': darkMuted,
    '--admin-search-placeholder': darkMuted,
    '--admin-search-icon': darkMuted,
    '--admin-search-hover-surface': ladder.highest,
    '--admin-table-surface': ladder.low,
    '--admin-table-header-surface': ladder.highest,
    '--admin-table-row-hover-surface': ladder.container,
    '--admin-table-footer-surface': ladder.highest,
    '--admin-table-border': darkDivider,
    '--admin-table-text': darkMuted,
    '--admin-table-header-text': darkInk,
    '--admin-table-chip-surface': ladder.highest,
    '--admin-table-chip-border': darkOutline,
    '--admin-table-chip-text': darkMuted,
    '--admin-form-card-surface': ladder.high,
    '--admin-form-field-surface': ladder.lowest,
    '--admin-form-field-text': darkInk,
    '--admin-form-muted-text': darkMuted,
    '--admin-form-disabled-text': darkMuted,
    '--admin-form-label-text': darkMuted,
    '--admin-field-surface': ladder.lowest,
    '--admin-field-outline': darkOutline,
    '--admin-field-surface-hover': ladder.low,
    '--admin-dialog-scrim': 'rgba(0, 0, 0, 0.7)',
    ...DARK_STATUS_INKS,
});

const applyPersonalContrast = (
    tokens: Record<string, string>,
    contrast: Exclude<AdminContrast, 'standard'>,
    scheme: 'light' | 'dark',
) => {
    const minimum = contrast === 'high' ? 7 : 5.5;
    const surfaces = [
        tokens['--admin-form-card-surface'],
        tokens['--admin-field-surface'],
        tokens['--admin-field-surface-hover'],
        tokens['--m3-surface-container'],
    ];
    const ink = keepReadableOn(tokens['--m3-on-surface'], surfaces, minimum);
    const muted = keepReadableOn(tokens['--m3-on-surface-variant'], surfaces, minimum);
    const link = keepReadableOn(tokens['--m3-primary'], surfaces, minimum);
    const selectedSurface = tokens['--admin-field-selected-surface'];
    const selectedInk = keepReadableOn(tokens['--admin-field-selected-text'], selectedSurface, minimum);
    const readableSelection = keepReadableOn(selectedSurface, selectedInk, minimum);

    return {
        ...tokens,
        '--m3-on-surface': ink,
        '--m3-on-surface-variant': muted,
        // Dark only: light never writes the scheme ink, so its legacy literals stay as they were.
        ...(tokens['--admin-scheme-on-surface'] && {
            '--admin-scheme-on-surface': ink,
            '--admin-scheme-on-surface-variant': muted,
        }),
        '--admin-form-field-text': ink,
        '--admin-form-label-text': muted,
        '--admin-form-muted-text': muted,
        '--admin-link-text': link,
        // Both brand inks (rest and hover) follow the personal threshold, not only the rest one.
        ...primaryTextTokens(link, surfaces, minimum),
        ...adminStageTokens(tokens['--oriso-app-accent-dark'], scheme, minimum, tokens['--oriso-app-accent-light']),
        '--admin-field-outline': keepReadableOn(tokens['--admin-field-outline'], surfaces, 3),
        '--admin-field-focus': keepReadableOn(tokens['--m3-primary'], surfaces, 3),
        '--admin-field-selected-surface': readableSelection,
        '--admin-field-selected-text': selectedInk,
    };
};

/**
 * "Grautonwärme" (ORISO-Frontend#2981 `greyWarmthPalettes`, constants in its `orisoTuning`): an integer
 * w in −12 … +12 (rounded, clamped). The surface greys (NEUTRAL) take HCT hue 50 for w >= 0 and 250.5
 * for w < 0 at chroma |w|; lines and text (NEUTRAL_VARIANT) take the opposite hue at chroma 0 for w = 0,
 * else 4 + (|w| − 1) · 4 / 11. Unset (null, undefined, NaN) leaves today's greys untouched.
 *
 * The Admin has no HCT engine and takes no new dependency for it, so the light tones the app uses
 * (LIGHT_NEUTRAL_TONES: surface 98, container low 96, container 94, high 92, highest 90, on-surface 10;
 * variant 30, 50, 80) are the Frontend engine's own values, generated once per w with
 * material-color-utilities 0.4.0 `TonalPalette.fromHueAndChroma(hue, chroma).tone(t)`.
 */
const GREY_WARMTH_LIMIT = 12;
const GREY_WARMTH_ROLES = [
    '--m3-surface',
    '--m3-surface-container-low',
    '--m3-surface-container',
    '--m3-surface-container-high',
    '--m3-surface-container-highest',
    '--m3-on-surface',
    '--m3-on-surface-variant',
    '--m3-outline',
    '--m3-outline-variant',
] as const;
/** Row w + 12, columns in GREY_WARMTH_ROLES order. */
const GREY_WARMTH_TONES: readonly (readonly string[])[] = [
    ['#f7f9ff', '#eef4ff', '#e6effc', '#e0e9f7', '#dae3f1', '#131c26', '#52443c', '#85746b', '#d7c2b8'], // -12
    ['#f7f9ff', '#eef4ff', '#e7eefb', '#e1e9f5', '#dbe3ef', '#141c25', '#52443d', '#84746b', '#d6c3b9'], // -11
    ['#f7f9ff', '#eef4ff', '#e8eef9', '#e2e9f4', '#dce3ee', '#151c24', '#51443d', '#83746c', '#d6c3b9'], // -10
    ['#f7f9ff', '#eff4fe', '#e9eef8', '#e3e8f2', '#dde3ec', '#161c23', '#51443e', '#83746c', '#d5c3ba'], // -9
    ['#f7f9ff', '#f0f4fc', '#eaeef6', '#e4e8f1', '#dee3eb', '#171c22', '#50443e', '#82746d', '#d4c3bb'], // -8
    ['#f7f9ff', '#f1f4fb', '#ebeef5', '#e5e8ef', '#dfe2ea', '#181c21', '#50443f', '#82746e', '#d4c3bb'], // -7
    ['#f7f9ff', '#f2f3f9', '#eceef4', '#e6e8ee', '#e0e2e8', '#191c20', '#4f453f', '#81756e', '#d3c3bc'], // -6
    ['#f8f9fe', '#f3f3f8', '#edeef2', '#e7e8ed', '#e1e2e7', '#191c1f', '#4f453f', '#81756f', '#d2c4bd'], // -5
    ['#f9f9fc', '#f4f3f7', '#eeedf1', '#e8e8eb', '#e2e2e5', '#1a1c1e', '#4e4540', '#80756f', '#d2c4bd'], // -4
    ['#faf9fb', '#f4f3f5', '#efedf0', '#e9e8ea', '#e3e2e4', '#1a1c1d', '#4e4540', '#807570', '#d1c4be'], // -3
    ['#fbf9fa', '#f5f3f4', '#efedee', '#eae7e9', '#e4e2e3', '#1b1b1d', '#4d4541', '#7f7570', '#d0c4be'], // -2
    ['#fcf8f9', '#f6f3f3', '#f0eded', '#ebe7e7', '#e5e2e2', '#1c1b1c', '#4d4541', '#7e7571', '#d0c4bf'], // -1
    ['#f9f9f9', '#f3f3f3', '#eeeeee', '#e8e8e8', '#e2e2e2', '#1b1b1b', '#474747', '#777777', '#c6c6c6'], // 0
    ['#fef8f6', '#f8f2f0', '#f3edeb', '#ede7e5', '#e7e1df', '#1d1b1a', '#45474a', '#76777a', '#c6c6ca'], // 1
    ['#fff8f5', '#faf2ef', '#f4ece9', '#eee6e4', '#e9e1de', '#1e1b19', '#45474a', '#76777a', '#c6c6ca'], // 2
    ['#fff8f5', '#fcf1ed', '#f6ece8', '#f0e6e2', '#eae0dc', '#1f1b18', '#45474a', '#75777b', '#c5c6ca'], // 3
    ['#fff8f5', '#fef1eb', '#f8ebe6', '#f2e6e0', '#ece0db', '#201a17', '#44474b', '#75777b', '#c5c6cb'], // 4
    ['#fff8f5', '#fff1ea', '#faebe4', '#f4e5de', '#eee0d9', '#211a16', '#44474b', '#75777c', '#c5c6cb'], // 5
    ['#fff8f5', '#fff1ea', '#fceae2', '#f6e5dd', '#f0dfd7', '#221a15', '#44474c', '#74777c', '#c4c6cc'], // 6
    ['#fff8f5', '#fff1ea', '#feeae0', '#f8e4db', '#f2dfd5', '#231914', '#44474c', '#74777d', '#c4c6cc'], // 7
    ['#fff8f5', '#fff1ea', '#ffeadf', '#fae4d9', '#f4ded3', '#241913', '#43474c', '#74777d', '#c4c6cd'], // 8
    ['#fff8f5', '#fff1ea', '#ffeadf', '#fce3d7', '#f6ded2', '#251912', '#43474d', '#73777d', '#c3c7cd'], // 9
    ['#fff8f5', '#fff1ea', '#ffeadf', '#fee3d5', '#f8ddd0', '#261910', '#43474d', '#73777e', '#c3c7ce'], // 10
    ['#fff8f5', '#fff1ea', '#ffeadf', '#ffe3d4', '#faddce', '#27180f', '#42474d', '#73777e', '#c3c7ce'], // 11
    ['#fff8f5', '#fff1ea', '#ffeadf', '#ffe3d4', '#fbdccc', '#28180e', '#42474e', '#73777f', '#c2c7cf'], // 12
];

/** The light grey roles for a grey warmth, or nothing at all when it is unset. */
const greyWarmthTokens = (greyWarmth: number | null | undefined): Record<string, string> => {
    if (greyWarmth == null || !Number.isFinite(greyWarmth)) {
        return {};
    }
    const w = Math.max(-GREY_WARMTH_LIMIT, Math.min(GREY_WARMTH_LIMIT, Math.round(greyWarmth)));
    const tones = GREY_WARMTH_TONES[w + GREY_WARMTH_LIMIT];
    return Object.fromEntries(GREY_WARMTH_ROLES.map((name, index) => [name, tones[index]]));
};

const computeBasePalette = (
    seeds: TenantSeeds,
    scheme: OrisoSchemeName,
    contrast: AdminContrast = 'standard',
): OrisoPaletteResult => {
    const ladder = darkSurfaceLadder(contrast);
    const accentDark = normalizeHex(getAccentDark(seeds)) ?? DEFAULT_ACCENT_DARK;
    const explicitAccentLight = normalizeHex(getAccentLight(seeds));
    const errorSeed = resolveErrorSeed(seeds);
    const { accentLight, accentDim, accentAction, onAccentLightVariant, navIndicator } = defaultAccentTokens(
        accentDark,
        explicitAccentLight,
    );
    const onAccentDark = readableOn(accentDark);
    const onAccentLight = readableOn(accentLight);
    const onAccentAction = readableOn(accentAction);
    const tooPale = brandSeedCannotYieldPalette(getAccentDark(seeds));
    const signalTooClose = signalTooCloseToBrand(seeds);

    if (scheme !== 'light') {
        return {
            tooPale,
            signalTooClose,
            tokens: {
                ...invertedTokens(accentDark, accentLight, accentDim, onAccentLightVariant, errorSeed),
                ...(scheme === 'dark' && personalDarkSurfaceTokens(ladder)),
                ...adminStageTokens(accentDark, scheme, 4.5, accentLight),
                ...primaryTextTokens(
                    accentLight,
                    scheme === 'dark'
                        ? [ladder.surface, ladder.low, ladder.high, ladder.highest]
                        : ['#303030', '#474545', '#514f50'],
                ),
            },
        };
    }

    return {
        tooPale,
        signalTooClose,
        tokens: {
            ...ADMIN_TABLE_TOKENS,
            ...adminFieldTokens(accentLight, onAccentLightVariant),
            ...adminNavTokens(navIndicator, accentLight),
            '--m3-primary': accentDark,
            '--m3-on-primary': onAccentDark,
            '--m3-primary-container': accentLight,
            '--m3-on-primary-container': onAccentLight,
            // Brand-tinted text and icons ON the light container (mobile menu tiles).
            '--admin-accent-on-container': keepReadableOn(accentDark, accentLight),
            '--m3-primary-fixed': accentLight,
            '--m3-on-primary-fixed': onPrimaryFixed(accentDark, accentLight),
            '--m3-primary-fixed-dim': accentDim,
            // The brand's own deep tone on the pale fixed fill: a light brand (yellow) lands at 2.3:1, so lift it.
            '--m3-on-primary-fixed-variant': keepReadableOn(onAccentLightVariant, accentLight),
            // Snackbar action text on the success and warning containers, whatever the brand seed.
            '--m3-success-action': keepReadableOn(accentDark, '#e7effc'),
            '--m3-warning-action': keepReadableOn(accentDark, '#ffdad6'),
            '--m3-secondary': '#4c555f',
            '--m3-on-secondary': '#ffffff',
            '--m3-secondary-container': '#646d78',
            '--m3-on-secondary-container': '#e7effc',
            '--m3-error': errorSeed,
            '--m3-on-error': readableOn(errorSeed),
            '--m3-surface': '#fcf9f9',
            '--m3-on-surface': '#1a1c1e',
            '--m3-surface-container-low': '#f7f3f4',
            '--m3-surface-container': '#f0edee',
            '--m3-surface-container-high': '#eae7e8',
            '--m3-surface-container-highest': '#e4e2e2',
            '--m3-on-surface-variant': '#444748',
            '--m3-outline': '#747878',
            '--m3-outline-variant': '#c4c7c8',
            // The Träger's grey warmth for the app preview; the Admin's own chrome never sets one.
            ...greyWarmthTokens(seeds.greyWarmth),
            ...adminStageTokens(accentDark, 'light', 4.5, accentLight),
            ...primaryTextTokens(accentDark, LIGHT_TEXT_SURFACES),
            '--oriso-app-accent': accentDark,
            '--oriso-app-accent-dark': accentDark,
            '--oriso-app-accent-light': accentLight,
            '--oriso-app-on-accent': onAccentDark,
            '--oriso-app-accent-container': accentLight,
            '--oriso-app-chat-surface': '#ffffff',
            '--oriso-app-action': accentAction,
            '--oriso-app-on-action': onAccentAction,
        },
    };
};

/**
 * Ink tones of the personal "high" contrast level, same values as the Frontend
 * (ORISO-Frontend#2544). Surfaces keep the scheme's own; only text, icons and borders move toward
 * black (light) or white (dark), so the choice is visible even where the standard palette already
 * passes 7:1 and `applyPersonalContrast` alone would change nothing.
 */
export const HIGH_CONTRAST_INK_TONES = {
    light: { onSurface: 0, onSurfaceVariant: 20, outline: 30, outlineVariant: 50 },
    dark: { onSurface: 100, onSurfaceVariant: 92, outline: 80, outlineVariant: 60 },
} as const;

/** Tokens that paint a fill; the ink remap must never touch them. */
const isFillToken = (name: string) => /surface|background|scrim|container|picture-filter/.test(name);

/**
 * Moves the four neutral ink roles to their high-contrast tones, and every text or border token
 * that shares one of those colours with them (field outline, table and search text, scheme ink).
 */
const applyHighContrastInk = (tokens: Record<string, string>, scheme: 'light' | 'dark'): Record<string, string> => {
    const tones = HIGH_CONTRAST_INK_TONES[scheme];
    const roles = [
        ['--m3-on-surface', tones.onSurface],
        ['--m3-on-surface-variant', tones.onSurfaceVariant],
        ['--m3-outline', tones.outline],
        ['--m3-outline-variant', tones.outlineVariant],
    ] as const;
    const remap = new Map<string, string>();
    roles.forEach(([name, tone]) => {
        const current = tokens[name]?.toLowerCase();
        if (current && !remap.has(current)) remap.set(current, toneOf(current, tone));
    });
    const next: Record<string, string> = {};
    Object.entries(tokens).forEach(([name, value]) => {
        const lifted = remap.get(value.toLowerCase());
        next[name] = lifted && !isFillToken(name) ? lifted : value;
    });
    roles.forEach(([name, tone]) => {
        if (tokens[name]) next[name] = toneOf(tokens[name], tone);
    });
    // Fields are drawn with the outline role in high contrast.
    next['--admin-field-outline'] = next['--m3-outline'];
    // Texts that keep a legacy literal in light (`var(--admin-scheme-*, <literal>)`) follow high
    // contrast too; standard and medium light still never write these.
    next['--admin-scheme-on-surface'] = next['--m3-on-surface'];
    next['--admin-scheme-on-surface-variant'] = next['--m3-on-surface-variant'];
    next['--admin-scheme-outline'] = next['--m3-outline'];
    return next;
};

/** Non-text minimum (WCAG 1.4.11) for the keyboard focus ring. */
export const FOCUS_RING_MIN_CONTRAST = 3;

/**
 * The keyboard focus ring follows the brand ink, like the Frontend's `--oriso-focus-ring-color`:
 * a dark tone of the brand on light surfaces, a light tone on dark ones. In light and dark it IS the
 * legible brand ink (`--oriso-primary-text`, >= 4.5:1 on every workspace surface of the scheme and
 * contrast level), so it clears 3:1 everywhere. The inverted shell keeps its tiles light, so its ring
 * is the brand's dark tone for those. `--admin-focus-ring-on-light` is the ring for surfaces that stay
 * white in every scheme (the editor's text surface).
 */
/** The surfaces a selected control sits on: workspace, card, field and their containers. */
const controlSurfaces = (tokens: Record<string, string>, scheme: OrisoSchemeName): string[] =>
    scheme === 'light'
        ? LIGHT_TEXT_SURFACES
        : [
              tokens['--admin-workspace-background'],
              tokens['--admin-form-card-surface'],
              tokens['--admin-field-surface'],
              tokens['--admin-field-surface-hover'],
              tokens['--m3-surface'],
              tokens['--m3-surface-container'],
              tokens['--m3-surface-container-high'],
          ].filter((value): value is string => Boolean(value) && /^#[0-9a-f]{6}$/i.test(value));

/** The field error red the Admin always used (`--form-error`). */
const FORM_ERROR = '#cc0000';

/** Tone of the brand's light accent for active controls on dark surfaces (M3 dark primary, like the Frontend). */
export const DARK_CONTROL_TONE = 80;

/**
 * Active controls (selected radio dot and ring, switch track when on, ticked checkbox, the help FAB) must LOOK
 * active (Frank, round 3): in light the brand fill, in dark the brand's light accent (tone 80: a light pink-red
 * for red, a light yellow for yellow), never a neutral pale grey (reads as inactive) and never the raw fill
 * (red on dark). Kept >= 3:1 (WCAG 1.4.11) against every surface it sits on, in every scheme and contrast
 * level; a fill that cannot reach it (yellow on light paper, 1.6:1) is moved toward black until it does.
 * `--admin-on-control-active` is the tick/thumb/icon on that fill.
 */
const withActiveControl = (tokens: Record<string, string>, seeds: TenantSeeds, scheme: OrisoSchemeName) => {
    if (scheme === 'inverted') return tokens;
    const brand = normalizeHex(getAccentDark(seeds)) ?? DEFAULT_ACCENT_DARK;
    const preferred = scheme === 'dark' ? brandTone(brand, DARK_CONTROL_TONE) : brand;
    const fill = keepReadableOn(preferred, controlSurfaces(tokens, scheme), FOCUS_RING_MIN_CONTRAST);

    return {
        ...tokens,
        '--admin-control-active': fill,
        '--admin-on-control-active': readableOn(fill),
        // Field error state (label, outline, helper text, icon). It was a fixed #cc0000 in every scheme:
        // 2.44:1 on the dark card ("Support address" with an invalid e-mail, Frank round 3). Light keeps
        // #cc0000 (4.8:1 on the card); dark lifts it until it reads.
        '--admin-form-error': keepReadableOn(FORM_ERROR, controlSurfaces(tokens, scheme), 4.5),
    };
};

const withFocusRing = (tokens: Record<string, string>, seeds: TenantSeeds, scheme: OrisoSchemeName) => {
    const brand = normalizeHex(getAccentDark(seeds)) ?? DEFAULT_ACCENT_DARK;
    const onLight = keepReadableOn(brand, LIGHT_TEXT_SURFACES, FOCUS_RING_MIN_CONTRAST);

    return {
        ...withActiveControl(tokens, seeds, scheme),
        '--admin-focus-ring-color': scheme === 'inverted' ? onLight : tokens['--oriso-primary-text'],
        '--admin-focus-ring-on-light': onLight,
    };
};

const CONTRAST_THRESHOLD: Record<AdminContrast, number> = { standard: 4.5, medium: 5.5, high: 7 };

/**
 * Inks for surfaces that do not follow the scheme:
 * - `--admin-brand-ink-on-light`: brand text and icons on surfaces that stay light in every scheme (the
 *   editor card, #eae7e8). `--oriso-primary-text` is checked against the scheme's own surfaces only, so in
 *   dark it is a light tone that vanishes there.
 * - `--admin-input-active-border`: the active field border, >= 3:1 (WCAG 1.4.11) on the field surface. In
 *   the inverted scheme the fields stay light while `--oriso-primary-text` is lifted for the dark workspace.
 */
const withLightSurfaceInks = (tokens: Record<string, string>, seeds: TenantSeeds, threshold = 4.5) => {
    const brand = normalizeHex(getAccentDark(seeds)) ?? DEFAULT_ACCENT_DARK;
    const field = tokens['--admin-field-surface'] ?? '#fcf9f9';

    return {
        ...tokens,
        '--admin-brand-ink-on-light': keepReadableOn(brand, LIGHT_TEXT_SURFACES, threshold),
        '--admin-input-active-border': keepReadableOn(tokens['--oriso-primary-text'], field, FOCUS_RING_MIN_CONTRAST),
    };
};

/** M3 dark tones of the FAB menu pills: primary container (tone 30) with its tone-90 label. */
export const DARK_FAB_MENU_SURFACE_TONE = 30;
export const DARK_FAB_MENU_INK_TONE = 90;
const DARK_FAB_MENU_NEUTRAL_SURFACE = '#39414b';
const DARK_FAB_MENU_NEUTRAL_INK = '#e7effc';
/** The focus state layer of a pill: `color-mix(label 8%, fill)` in m3FabMenu.module.scss. */
const FAB_MENU_FOCUS_LAYER = 0.08;

/**
 * The FAB menu pills (tour launcher "?", policy menus) on a dark workspace. The shared tokens they use in
 * light are inverted in dark (`--admin-accent-on-container` becomes the pale accent), so the pills turned
 * into light rose cards with dark red text, and the neutral pill into pale grey with near-white text.
 * Dark gets the M3 dark container roles instead; light writes nothing and keeps its own fallbacks.
 */
const withDarkFabMenu = (
    tokens: Record<string, string>,
    seeds: TenantSeeds,
    scheme: OrisoSchemeName,
    threshold = 4.5,
) => {
    if (scheme === 'light') return tokens;
    const brand = normalizeHex(getAccentDark(seeds)) ?? DEFAULT_ACCENT_DARK;
    const surface = brandTone(brand, DARK_FAB_MENU_SURFACE_TONE);
    // A focused pill mixes 8% of its light label into the fill (m3FabMenu.module.scss). The label is checked
    // against the fill mixed with white too, the lightest that focus layer can get.
    const withFocus = (fill: string) => [fill, mix(fill, '#ffffff', FAB_MENU_FOCUS_LAYER)];

    return {
        ...tokens,
        '--admin-fab-menu-surface': surface,
        '--admin-fab-menu-on-surface': keepReadableOn(
            brandTone(brand, DARK_FAB_MENU_INK_TONE),
            withFocus(surface),
            threshold,
        ),
        '--admin-fab-menu-neutral-surface': DARK_FAB_MENU_NEUTRAL_SURFACE,
        '--admin-fab-menu-on-neutral-surface': keepReadableOn(
            DARK_FAB_MENU_NEUTRAL_INK,
            withFocus(DARK_FAB_MENU_NEUTRAL_SURFACE),
            threshold,
        ),
    };
};

/**
 * The contrast layer (ORISO-Admin#1742, same contract as ORISO-Frontend#1134): High replaces the
 * soft grey steps with one flat surface, white in light and near black in dark, and the edges do
 * the separating. Every fill token that carried one of the neutral surface colours moves to it.
 */
export const HIGH_CONTRAST_FLAT_SURFACE = { light: '#ffffff', dark: '#131314' } as const;
const LAYER_SURFACES = [
    '--m3-surface',
    '--m3-surface-container-lowest',
    '--m3-surface-container-low',
    '--m3-surface-container',
    '--m3-surface-container-high',
    '--m3-surface-container-highest',
    '--admin-workspace-background',
    '--admin-form-card-surface',
    '--admin-table-surface',
    '--admin-table-header-surface',
    '--admin-search-surface',
    '--admin-field-surface',
];
const flattenSurfaces = (tokens: Record<string, string>, scheme: 'light' | 'dark') => {
    const flat = HIGH_CONTRAST_FLAT_SURFACE[scheme];
    const neutral = new Set(LAYER_SURFACES.flatMap((name) => (tokens[name] ? [tokens[name].toLowerCase()] : [])));
    const next: Record<string, string> = {};
    Object.entries(tokens).forEach(([name, value]) => {
        // Interaction-state fills (hover, selected, pressed, active, focus) keep their step: on the
        // flat surface they are what shows the state. Every other neutral fill becomes the surface.
        const interactionState = /hover|selected|pressed|active|focus/.test(name);
        // Role containers (primary, secondary, error, …) keep their fill even when it happens to be grey.
        const roleFill = /primary|secondary|tertiary|accent|brand|error|success|warning|info/.test(name);
        next[name] =
            !interactionState && !roleFill && isFillToken(name) && neutral.has(value.toLowerCase()) ? flat : value;
    });
    // Light leaves the M3 surface ladder to `app.css`; High writes it, so it is flat too.
    LAYER_SURFACES.forEach((name) => {
        next[name] = flat;
    });
    return next;
};

/** Edge minimum per level: WCAG 1.4.11 asks 3:1; High asks the text bar. */
const LAYER_EDGE_MINIMUM = { medium: 3, high: 7 } as const;

/**
 * The layer edge: the quiet outline walked toward the ink until it clears the minimum on every
 * surface. Cards, tiles and dialogs (`--admin-card-outline`) and tables (`--admin-table-border`)
 * draw it; `app.css` drops the card elevation and underlines links in High.
 */
const withLayerEdge = (
    tokens: Record<string, string>,
    scheme: 'light' | 'dark',
    contrast: Exclude<AdminContrast, 'standard'>,
) => {
    // Light Medium keeps the M3 ladder of `app.css`, so its static surfaces count too.
    const surfaces = [
        ...LAYER_SURFACES.flatMap((name) => (tokens[name] ? [tokens[name]] : [])),
        ...(scheme === 'light' && contrast === 'medium' ? LIGHT_TEXT_SURFACES : []),
    ];
    const passes = (candidate: string) =>
        surfaces.every((surface) => contrastRatio(candidate, surface) >= LAYER_EDGE_MINIMUM[contrast]);
    const base = tokens['--m3-outline-variant'];
    let tone = Math.round(lightnessOf(base));
    const step = scheme === 'light' ? -1 : 1;
    while (!passes(toneOf(base, tone)) && tone > 0 && tone < 100) tone += step;
    const edge = toneOf(base, tone);
    return { ...tokens, '--admin-layer-edge': edge, '--admin-card-outline': edge, '--admin-table-border': edge };
};

export const computeOrisoPalette = (
    seeds: TenantSeeds,
    scheme: OrisoSchemeName = 'light',
    contrast: AdminContrast = 'standard',
): OrisoPaletteResult => {
    const palette = computeBasePalette(seeds, scheme, contrast);
    if (contrast === 'standard' || scheme === 'inverted') {
        return {
            ...palette,
            tokens: withDarkFabMenu(
                withLightSurfaceInks(withFocusRing(palette.tokens, seeds, scheme), seeds),
                seeds,
                scheme,
            ),
        };
    }
    const inked =
        contrast === 'high' ? applyHighContrastInk(flattenSurfaces(palette.tokens, scheme), scheme) : palette.tokens;

    return {
        ...palette,
        tokens: withLayerEdge(
            withDarkFabMenu(
                withLightSurfaceInks(
                    withFocusRing(applyPersonalContrast(inked, contrast, scheme), seeds, scheme),
                    seeds,
                    CONTRAST_THRESHOLD[contrast],
                ),
                seeds,
                scheme,
                CONTRAST_THRESHOLD[contrast],
            ),
            scheme,
            contrast,
        ),
    };
};
