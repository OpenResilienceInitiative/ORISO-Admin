import { describe, expect, it } from 'vite-plus/test';
import i18n from '../i18n';
import { SUPPORTED_LANGUAGES } from '../utils/language';
import { permissionsIntroLocaleKeys } from './permissionsIntroKeys';

describe('Funktionszugriff overview in the supported Admin languages', () => {
    it.each(SUPPORTED_LANGUAGES)('%s registers each overview message without a fallback', (language) => {
        const missing = permissionsIntroLocaleKeys.filter((key) => {
            const value = i18n.getResource(language, 'translations', key);
            return typeof value !== 'string' || value.trim() === '' || value === key;
        });
        expect(missing, `Missing overview translations in ${language}`).toEqual([]);
    });

    it('uses informal address in the informal German lead', () => {
        expect(i18n.getFixedT('de@informal')('tenants.permissions.intro.lead')).toContain('legst du fest');
    });
});
