import { describe, expect, it } from 'vite-plus/test';
import i18n from '../i18n';
import { SUPPORTED_LANGUAGES } from '../utils/language';
import { sessionPolicyLocaleKeys } from './sessionPolicyKeys';

const placeholders = (message: string) => [...message.matchAll(/{{\s*(\w+)\s*}}/g)].map((match) => match[1]).sort();

/** ORISO-Admin#1623: the sign-out card has its texts in all seven Admin languages. */
describe('sign-out settings in the supported Admin languages', () => {
    it.each(SUPPORTED_LANGUAGES)('%s registers each message without a fallback', (language) => {
        const getOwnMessage = (key: string) => i18n.getResource(language, 'translations', key);
        const missing = sessionPolicyLocaleKeys.filter((key) => {
            const value = getOwnMessage(key);
            return typeof value !== 'string' || value.trim() === '' || value === key;
        });
        expect(missing, `Missing sign-out translations in ${language}`).toEqual([]);

        sessionPolicyLocaleKeys.forEach((key) => {
            const source = i18n.getResource('en', 'translations', key);
            expect(placeholders(getOwnMessage(key)), `${language}:${key}`).toEqual(placeholders(source));
        });
    });

    it('carries no key outside the list in the per-language files', () => {
        (['fr', 'ru', 'tr', 'ti'] as const).forEach((language) => {
            const own = Object.keys(i18n.getResourceBundle(language, 'translations')).filter((key) =>
                key.startsWith('globalSettings.sessionPolicy.'),
            );
            expect(own.sort()).toEqual([...sessionPolicyLocaleKeys].sort());
        });
    });
});
