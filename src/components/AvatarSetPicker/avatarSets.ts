import type { FC, SVGProps } from 'react';
import { contrastRatio } from '../../utils/contrastRatio';
import { DEFAULT_PRIMARY_SEED } from '../../utils/theme/orisoScheme';
import { ANIMAL_AVATARS } from '../../resources/img/svg/avatars';

/**
 * Avatar sets an admin can choose (ORISO-Admin#1527). An avatar set is the
 * picture world for the small round avatars of one audience; the pseudonym of
 * an advice seeker follows the set (animals: "freundliche Katze Mika",
 * geometry: "Blauer Kreis 482", persons: "Blaue Mika 482").
 *
 * `initials` is not artwork: it is the neutral two-letter avatar, offered for
 * counsellors only.
 */
export type AvatarSetId = 'animals' | 'geometry' | 'persons' | 'initials';

/** Who the chosen set is drawn for. Each audience has its own choice. */
export type AvatarAudience = 'askers' | 'counsellors';

export type AvatarSetSelection = Record<AvatarAudience, AvatarSetId>;

export const AVATAR_AUDIENCES: readonly AvatarAudience[] = ['askers', 'counsellors'];

/** The sets offered per audience, in pill order. */
export const AVATAR_SETS_BY_AUDIENCE: Record<AvatarAudience, readonly AvatarSetId[]> = {
    askers: ['animals', 'geometry', 'persons'],
    counsellors: ['animals', 'geometry', 'persons', 'initials'],
};

/** Without an admin choice nothing changes: both audiences keep the animals. */
export const DEFAULT_AVATAR_SETS: AvatarSetSelection = { askers: 'animals', counsellors: 'animals' };

const isSetFor = (audience: AvatarAudience, value: unknown): value is AvatarSetId =>
    typeof value === 'string' && (AVATAR_SETS_BY_AUDIENCE[audience] as readonly string[]).includes(value);

/**
 * The selection a theming read stands for. An unset or unknown value is the default (animals),
 * which is what every tenant showed before the sets existed.
 */
export const avatarSetSelectionFromTheming = (
    theming?: { avatarSetAskers?: string | null; avatarSetCounsellors?: string | null } | null,
): AvatarSetSelection => ({
    askers: isSetFor('askers', theming?.avatarSetAskers) ? theming.avatarSetAskers : DEFAULT_AVATAR_SETS.askers,
    counsellors: isSetFor('counsellors', theming?.avatarSetCounsellors)
        ? theming.avatarSetCounsellors
        : DEFAULT_AVATAR_SETS.counsellors,
});

export const avatarSetSelectionsEqual = (a: AvatarSetSelection, b: AvatarSetSelection) =>
    AVATAR_AUDIENCES.every((audience) => a[audience] === b[audience]);

export interface AvatarGlyph {
    id: string;
    Icon: FC<SVGProps<SVGSVGElement>>;
}

const toGlyphs = (modules: Record<string, FC<SVGProps<SVGSVGElement>>>): AvatarGlyph[] =>
    Object.entries(modules)
        .map(([path, Icon]) => ({ id: path.split('/').pop()?.replace('.svg', '') ?? path, Icon }))
        .sort((a, b) => a.id.localeCompare(b.id));

/*
 * Geometry (45) and persons (153) drawings: Noun Project, Noun Pro licence
 * (no attribution needed). Exact duplicates were dropped on import; the
 * viewBox is the artist's 1200×1200 canvas, the renderer sizes the glyph.
 */
const GEOMETRY_GLYPHS = toGlyphs(
    import.meta.glob('../../resources/img/svg/avatar-sets/geometry/*.svg', {
        eager: true,
        import: 'ReactComponent',
    }) as Record<string, FC<SVGProps<SVGSVGElement>>>,
);

const PERSON_GLYPHS = toGlyphs(
    import.meta.glob('../../resources/img/svg/avatar-sets/persons/*.svg', {
        eager: true,
        import: 'ReactComponent',
    }) as Record<string, FC<SVGProps<SVGSVGElement>>>,
);

const GLYPHS: Record<Exclude<AvatarSetId, 'initials'>, AvatarGlyph[]> = {
    animals: ANIMAL_AVATARS,
    geometry: GEOMETRY_GLYPHS,
    persons: PERSON_GLYPHS,
};

/** How many sample avatars a preview shows. The same count for every set, so the rows compare. */
export const PREVIEW_COUNT = 8;

/** Sample initials for the initials preview: neutral, clearly not a real person. */
const SAMPLE_INITIALS = ['MK', 'AS', 'JB', 'LT', 'NE', 'RW', 'DH', 'SO'];

export type AvatarPreviewItem = { id: string; Icon: AvatarGlyph['Icon'] } | { id: string; initials: string };

/**
 * The sample avatars for one set: an even spread across the whole set rather
 * than the first few alphabetically, so the preview shows its range.
 */
export const previewFor = (setId: AvatarSetId, count = PREVIEW_COUNT): AvatarPreviewItem[] => {
    if (setId === 'initials') {
        return SAMPLE_INITIALS.slice(0, count).map((initials) => ({ id: initials, initials }));
    }
    const glyphs = GLYPHS[setId];
    if (glyphs.length <= count) return glyphs;
    const step = glyphs.length / count;
    return Array.from({ length: count }, (_, index) => glyphs[Math.floor(index * step)]);
};

export const isAvatarSetOffered = (audience: AvatarAudience, setId: string): setId is AvatarSetId =>
    (AVATAR_SETS_BY_AUDIENCE[audience] as readonly string[]).includes(setId);

const HEX6 = /^#[0-9a-f]{6}$/i;
/** The two inks the app's avatars use (ORISO-Frontend `pickIconColor`). */
const INK_DARK = '#1a1a1a';
const INK_LIGHT = '#ffffff';

/** The ink with more contrast on `fill`, as the app picks it. */
const inkOn = (fill: string) =>
    contrastRatio(fill, INK_DARK) >= contrastRatio(fill, INK_LIGHT) ? INK_DARK : INK_LIGHT;

/**
 * Counsellor previews: the configured primary as it is (the same in every mode, like the app's counsellor
 * avatars), with the ink that contrasts more. Without a usable primary: the default primary seed the
 * installation ships with, never a separate fixed colour.
 */
export const avatarPreviewColours = (primary?: string | null): { fill: string; ink: string } => {
    const configured = primary?.trim().toLowerCase();
    const fill = configured && HEX6.test(configured) ? configured : DEFAULT_PRIMARY_SEED;
    return { fill, ink: inkOn(fill) };
};

/**
 * The 52 background colours advice seekers get in the app, one per pseudonym. Copied from
 * ORISO-Frontend `src/utils/anonName/engine.ts` (`AVATAR_COLORS`); keep both lists equal.
 */
export const ASKER_AVATAR_COLOURS: readonly string[] = [
    '#FCE7E6',
    '#F6BFBC',
    '#EEBBCB',
    '#F0908D',
    '#FCE2C4',
    '#EAD56B',
    '#D6E9CA',
    '#D8E698',
    '#EBF6F7',
    '#BBBCDE',
    '#BCE2E8',
    '#FABF14',
    '#A3C1AD',
    '#B0E0E6',
    '#96C8A2',
    '#B2AC88',
    '#F0DC82',
    '#F6DE9B',
    '#F7CAC9',
    '#C6D3E3',
    '#C9E4DE',
    '#C3B1D0',
    '#165E83',
    '#223A70',
    '#1E50A2',
    '#19448E',
    '#4C6CB3',
    '#007B43',
    '#B7282E',
    '#C9171E',
    '#6C2C2F',
    '#745399',
    '#5E4491',
    '#4F284B',
    '#1D697C',
    '#2C4F54',
    '#181B39',
    '#A22041',
    '#211915',
    '#004225',
    '#002147',
    '#003153',
    '#7F1734',
    '#800020',
    '#355E3B',
    '#005F6A',
    '#1B1F3B',
    '#472D47',
    '#4B2E44',
    '#48586A',
    '#5C2A4B',
    '#093824',
];

/**
 * Asker previews: an even spread across the 52 colours (Frank, 1 Dec: askers keep them), so the preview
 * shows the variety the app shows, each with the ink that contrasts more.
 */
export const askerPreviewColours = (count = PREVIEW_COUNT): { fill: string; ink: string }[] => {
    const step = ASKER_AVATAR_COLOURS.length / count;
    return Array.from({ length: count }, (_, index) => {
        const fill = ASKER_AVATAR_COLOURS[Math.floor(index * step + step / 2)];
        return { fill, ink: inkOn(fill) };
    });
};
