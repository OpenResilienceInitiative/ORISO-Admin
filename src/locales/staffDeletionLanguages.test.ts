import { describe, expect, it } from 'vite-plus/test';
import i18n from '../i18n';
import { SUPPORTED_LANGUAGES } from '../utils/language';
import { staffDeletionLocaleKeys } from './staffDeletionKeys';

const placeholders = (message: string) => [...message.matchAll(/{{\s*(\w+)\s*}}/g)].map((match) => match[1]).sort();
const ownMessage = (language: string, key: string) => i18n.getResource(language, 'translations', key);
const ARCHIVED = 'counselor.delete.now.archived';

/** ORISO-Frontend#2974: the delete dialog and its setting speak all seven Admin languages. */
describe('deleting a counsellor in the supported Admin languages', () => {
    it.each(SUPPORTED_LANGUAGES)('%s registers each message without a fallback', (language) => {
        const missing = staffDeletionLocaleKeys.filter((key) => !ownMessage(language, key)?.trim());
        expect(missing, `Missing texts in ${language}`).toEqual([]);

        staffDeletionLocaleKeys.forEach((key) => {
            expect(placeholders(ownMessage(language, key)), `${language}:${key}`).toEqual(
                placeholders(ownMessage('en', key)),
            );
        });
    });

    it.each(SUPPORTED_LANGUAGES)('%s has a text for every number of archived circles', (language) => {
        const text = i18n.getFixedT(language);
        const english = i18n.getFixedT('en');
        [1, 2, 5, 21].forEach((count) => {
            const message = text(ARCHIVED, { count, date: 'DATE' });
            expect(message).toContain(String(count));
            expect(message).toContain('DATE');
            if (language !== 'en') expect(message).not.toBe(english(ARCHIVED, { count, date: 'DATE' }));
        });
    });
});
