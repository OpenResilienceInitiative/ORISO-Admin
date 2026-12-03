import { describe, expect, it } from 'vite-plus/test';
import { ANIMAL_AVATARS } from '../../resources/img/svg/avatars';
import { DEFAULT_PRIMARY_SEED } from '../../utils/theme/orisoScheme';
import {
    AVATAR_SETS_BY_AUDIENCE,
    ASKER_AVATAR_COLOURS,
    askerPreviewColours,
    avatarPreviewColours,
    avatarSetSelectionFromTheming,
    DEFAULT_AVATAR_SETS,
    isAvatarSetOffered,
    PREVIEW_COUNT,
    previewFor,
} from './avatarSets';

describe('avatar sets (ORISO-Admin#1527)', () => {
    it('offers initials to counsellors only', () => {
        expect(AVATAR_SETS_BY_AUDIENCE.counsellors).toContain('initials');
        expect(AVATAR_SETS_BY_AUDIENCE.askers).not.toContain('initials');
        expect(isAvatarSetOffered('askers', 'initials')).toBe(false);
        expect(isAvatarSetOffered('counsellors', 'initials')).toBe(true);
    });

    it('changes nothing without a choice: both audiences default to the animals', () => {
        expect(DEFAULT_AVATAR_SETS).toEqual({ askers: 'animals', counsellors: 'animals' });
    });

    it('previews the same number of animals, spread across the whole set', () => {
        const preview = previewFor('animals');
        expect(preview).toHaveLength(PREVIEW_COUNT);
        expect(new Set(preview.map(({ id }) => id)).size).toBe(PREVIEW_COUNT);
        expect(preview[0].id).toBe(ANIMAL_AVATARS[0].id);
        expect(preview.at(-1)?.id).not.toBe(ANIMAL_AVATARS[PREVIEW_COUNT - 1].id);
    });

    it('previews initials as text, never as artwork', () => {
        const preview = previewFor('initials');
        expect(preview).toHaveLength(PREVIEW_COUNT);
        expect(preview.every((item) => 'initials' in item && /^[A-Z]{2}$/.test(item.initials))).toBe(true);
    });

    it('ships the geometry and persons sets and previews eight of each', () => {
        expect(previewFor('geometry', 1000)).toHaveLength(45);
        expect(previewFor('persons', 1000)).toHaveLength(153);
        expect(previewFor('geometry')).toHaveLength(PREVIEW_COUNT);
        expect(previewFor('persons')).toHaveLength(PREVIEW_COUNT);
    });
});

describe('avatarSetSelectionFromTheming (ORISO-Admin#1527)', () => {
    it('reads the chosen sets', () => {
        expect(
            avatarSetSelectionFromTheming({ avatarSetAskers: 'geometry', avatarSetCounsellors: 'initials' }),
        ).toEqual({ askers: 'geometry', counsellors: 'initials' });
    });

    it('falls back to the animals when nothing is chosen or the value is unknown', () => {
        expect(avatarSetSelectionFromTheming(undefined)).toEqual({ askers: 'animals', counsellors: 'animals' });
        expect(avatarSetSelectionFromTheming({ avatarSetAskers: null, avatarSetCounsellors: 'dinosaurs' })).toEqual({
            askers: 'animals',
            counsellors: 'animals',
        });
    });

    it('never gives advice seekers the initials, which are offered to counsellors only', () => {
        expect(avatarSetSelectionFromTheming({ avatarSetAskers: 'initials' }).askers).toBe('animals');
    });
});

describe('avatar preview colours (Frank, 1 Dec)', () => {
    it('fills counsellor previews with the configured primary, as it is, ink by contrast', () => {
        expect(avatarPreviewColours('#A5000A')).toEqual({ fill: '#a5000a', ink: '#ffffff' });
        expect(avatarPreviewColours('#ffe082')).toEqual({ fill: '#ffe082', ink: '#1a1a1a' });
    });

    it('falls back to the default primary seed the installation ships with, the same in every mode', () => {
        expect(avatarPreviewColours(undefined)).toEqual(avatarPreviewColours(DEFAULT_PRIMARY_SEED));
        expect(avatarPreviewColours('red')).toEqual(avatarPreviewColours(DEFAULT_PRIMARY_SEED));
    });

    it("shows advice seekers a spread of the app's 52 background colours, each with a legible ink", () => {
        expect(ASKER_AVATAR_COLOURS).toHaveLength(52);
        const tiles = askerPreviewColours(8);
        expect(tiles).toHaveLength(8);
        expect(new Set(tiles.map((tile) => tile.fill)).size).toBe(8);
        tiles.forEach((tile) => expect(ASKER_AVATAR_COLOURS).toContain(tile.fill));
        expect(tiles.some((tile) => tile.ink === '#1a1a1a')).toBe(true);
        expect(tiles.some((tile) => tile.ink === '#ffffff')).toBe(true);
    });
});
