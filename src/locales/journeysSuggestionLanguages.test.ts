import { describe, expect, it } from 'vite-plus/test';
import i18n from '../i18n';
import { SUPPORTED_LANGUAGES } from '../utils/language';
import { journeysSuggestionTranslations } from './journeysSuggestionTranslations';

const placeholders = (message: string) => [...message.matchAll(/{{\s*(\w+)\s*}}/g)].map((match) => match[1]).sort();

describe('unsaved journeys in the supported Admin languages (#1661)', () => {
    it.each(SUPPORTED_LANGUAGES)('%s registers each message without a fallback', (language) => {
        Object.entries(journeysSuggestionTranslations('en')).forEach(([key, english]) => {
            const own = i18n.getResource(language, 'translations', key);
            expect(own, `${language}:${key}`).toBeTruthy();
            expect(placeholders(own), `${language}:${key}`).toEqual(placeholders(english));
        });
    });

    it('uses informal address in informal German', () => {
        expect(i18n.getFixedT('de@informal')('journeys.tile.platformFirst')).toContain('kannst du');
    });
});
