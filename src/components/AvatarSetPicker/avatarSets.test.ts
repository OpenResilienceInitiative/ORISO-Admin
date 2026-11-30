import { describe, expect, it } from 'vite-plus/test';
import { ANIMAL_AVATARS } from '../../resources/img/svg/avatars';
import {
    AVATAR_SETS_BY_AUDIENCE,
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
