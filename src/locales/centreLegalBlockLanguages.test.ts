import { describe, expect, it } from 'vite-plus/test';
import i18n from '../i18n';
import { SUPPORTED_LANGUAGES } from '../utils/language';
import { centreLegalBlockLocaleKeys } from './centreLegalBlockKeys';

/** ORISO-Frontend#3068: the block notice has its texts in all seven Admin languages. */
describe('centre legal block in the supported Admin languages', () => {
    it.each(SUPPORTED_LANGUAGES)('%s registers each message without a fallback', (language) => {
        const missing = centreLegalBlockLocaleKeys.filter((key) => !i18n.getResource(language, 'translations', key));
        expect(missing).toEqual([]);
        expect(i18n.getResource(language, 'translations', 'agency.legalBlock.missing')).toContain('{{texts}}');
    });
});
