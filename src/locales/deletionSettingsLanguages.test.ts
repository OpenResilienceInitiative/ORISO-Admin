import { describe, expect, it } from 'vite-plus/test';
import i18n from '../i18n';
import translationDe from './de/translation.json';

describe('deletion settings in informal German', () => {
    it('shows the German texts instead of the English fallback', () => {
        const missing = Object.entries(translationDe)
            .filter(([key]) => key.startsWith('globalSettings.deletion.'))
            .filter(([key, text]) => i18n.getResource('de@informal', 'translations', key) !== text)
            .map(([key]) => key);

        expect(missing).toEqual([]);
    });
});

const PREFIX = 'globalSettings.deletion.';
const PLURAL = /_(one|few|many|other)$/;
/** Only the counted durations are plurals; `inactive.otherMonths` and the like are not. */
const baseKey = (key: string) => (key.startsWith(`${PREFIX}duration.`) ? key.replace(PLURAL, '') : key);
const placeholders = (text: string) => [...new Set(text.match(/{{\w+}}/g) ?? [])].sort();
const messages = (language: string) =>
    Object.entries(i18n.getResourceBundle(language, 'translations') as Record<string, string>).filter(([key]) =>
        key.startsWith(PREFIX),
    );
const german = new Map(messages('de').map(([key, text]) => [baseKey(key), placeholders(text)]));

describe.each(['en', 'fr', 'ru', 'tr', 'ti'])('deletion settings in %s', (language) => {
    it('has a text of its own for every German one, with the same placeholders', () => {
        expect(new Map(messages(language).map(([key, text]) => [baseKey(key), placeholders(text)]))).toEqual(german);
    });

    it('has every plural form the language needs', () => {
        const forms = new Intl.PluralRules(language).resolvedOptions().pluralCategories;
        // French and others use "many" for millions only; i18next then falls back to "other".
        const needed = language === 'ru' ? forms : ['one', 'other'];
        const keys = new Set(messages(language).map(([key]) => key));
        const missing = ['seconds', 'minutes', 'hours', 'days']
            .flatMap((unit) => needed.map((form) => `${PREFIX}duration.${unit}_${form}`))
            .filter((key) => !keys.has(key));

        expect(missing).toEqual([]);
    });
});
