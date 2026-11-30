import type { FC, SVGProps } from 'react';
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

export interface AvatarGlyph {
    id: string;
    Icon: FC<SVGProps<SVGSVGElement>>;
}

const toGlyphs = (modules: Record<string, FC<SVGProps<SVGSVGElement>>>): AvatarGlyph[] =>
    Object.entries(modules)
        .map(([path, Icon]) => ({ id: path.split('/').pop()?.replace('.svg', '') ?? path, Icon }))
        .sort((a, b) => a.id.localeCompare(b.id));

/*
 * The geometry and persons drawings land in these folders with checkpoint 3 of
 * #1527 (Noun Project, Noun Pro licence). Until then the globs are empty and
 * the picker says so instead of showing empty circles.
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
 * Returns an empty list while a set has no artwork yet.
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
