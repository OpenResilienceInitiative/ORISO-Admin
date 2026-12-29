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
