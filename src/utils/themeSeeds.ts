import { normalizeSeedHex } from './theme/seedUsability';

export interface ThemingSeedFields {
    primaryColor?: string | null;
    secondaryColor?: string | null;
    accent?: string | null;
    signal?: string | null;
    /**
     * Grautonwärme, −12 (cool) … +12 (warm), 0 a deliberate neutral. null: not set, the Träger follows
     * the platform. On update null/absent keeps the stored value; the platform's value resets to null.
     */
    greyWarmth?: number | null;
}

export interface TenantSeeds {
    accentDark?: string;
    accentLight?: string;
    signal?: string;
    /** Grautonwärme; undefined when not set. */
    greyWarmth?: number;
    /** @deprecated API compatibility alias for accentDark. */
    primary?: string;
    /** @deprecated API compatibility alias for accentLight. */
    accent?: string;
}

export const getAccentDark = (seeds?: TenantSeeds | null): string | undefined => seeds?.accentDark ?? seeds?.primary;

export const getAccentLight = (seeds?: TenantSeeds | null): string | undefined => seeds?.accentLight ?? seeds?.accent;

export const getSignal = (seeds?: TenantSeeds | null): string | undefined => seeds?.signal;

export const GREY_WARMTH_MIN = -12;
export const GREY_WARMTH_MAX = 12;

/** An integer in −12 … +12; anything else is no grey warmth at all. */
export const isGreyWarmth = (value: number | null | undefined): value is number =>
    value != null && Number.isInteger(value) && value >= GREY_WARMTH_MIN && value <= GREY_WARMTH_MAX;

export const readSeeds = (theming?: ThemingSeedFields | null): TenantSeeds => {
    const accentDark = theming?.primaryColor ?? undefined;
    const accentLight = theming?.accent ?? undefined;
    const signal = theming?.signal ?? undefined;
    const greyWarmth = isGreyWarmth(theming?.greyWarmth) ? theming.greyWarmth : undefined;

    return {
        accentDark,
        accentLight,
        signal,
        greyWarmth,
        primary: accentDark,
        accent: accentLight,
    };
};

export const buildSeedUpdate = (seeds: TenantSeeds): ThemingSeedFields => {
    const accentDark = normalizeSeedHex(getAccentDark(seeds));
    const accentLight = normalizeSeedHex(getAccentLight(seeds));
    const signal = normalizeSeedHex(getSignal(seeds));
    const update: ThemingSeedFields = {};

    if (accentDark) {
        update.primaryColor = accentDark;
    }

    if (accentLight) {
        update.accent = accentLight;
    }

    if (signal) {
        update.signal = signal;
    }

    // Never null: on the server null keeps the stored value. A reset sends the platform's value.
    if (isGreyWarmth(seeds.greyWarmth)) {
        update.greyWarmth = seeds.greyWarmth;
    }

    return update;
};
