import { describe, expect, it } from 'vite-plus/test';
import i18n from './i18n';
import translationDe from './locales/de/translation.json';

describe('received legal templates in informal German (#1024)', () => {
    it('shows the German legal wording instead of falling back to English', async () => {
        await i18n.changeLanguage('de@informal');
        const keys = Object.keys(translationDe).filter((key) => key.startsWith('legal.proposal.'));
        expect(keys).toContain('legal.proposal.ownership.platform');
        keys.forEach((key) => expect(i18n.t(key, { count: 2 })).not.toBe(i18n.getFixedT('en')(key, { count: 2 })));
        expect(i18n.t('legal.proposal.ownership.platform')).toContain('Plattformbetreiber');
        await i18n.changeLanguage('en');
    });
});
