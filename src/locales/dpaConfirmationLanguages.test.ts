import { describe, expect, it } from 'vite-plus/test';
import i18n from '../i18n';
import { SUPPORTED_LANGUAGES } from '../utils/language';
import { dpaConfirmationLocaleKeys } from './dpaConfirmationKeys';

const placeholders = (message: string) => [...message.matchAll(/{{\s*(\w+)\s*}}/g)].map((match) => match[1]).sort();

/** ORISO-Admin#1624: the contract confirmation has its texts in all seven Admin languages. */
describe('contract confirmation in the supported Admin languages', () => {
    it.each(SUPPORTED_LANGUAGES)('%s registers each message without a fallback', (language) => {
        const getOwnMessage = (key: string) => i18n.getResource(language, 'translations', key);
        const missing = dpaConfirmationLocaleKeys.filter((key) => {
            const value = getOwnMessage(key);
            return typeof value !== 'string' || value.trim() === '' || value === key;
        });
        expect(missing, `Missing confirmation translations in ${language}`).toEqual([]);

        dpaConfirmationLocaleKeys.forEach((key) => {
            const source = i18n.getResource('en', 'translations', key);
            expect(placeholders(getOwnMessage(key)), `${language}:${key}`).toEqual(placeholders(source));
        });
    });

    it('carries no key outside the list in the per-language files', () => {
        (['de@informal', 'fr', 'ru', 'tr', 'ti'] as const).forEach((language) => {
            const ours = (key: string) => key.startsWith('links.dpaConfirmation.');
            const own = Object.keys(i18n.getResourceBundle(language, 'translations')).filter(ours);
            expect(own.sort()).toEqual(dpaConfirmationLocaleKeys.filter(ours).sort());
        });
    });
});
