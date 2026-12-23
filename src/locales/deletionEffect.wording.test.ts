import { describe, expect, it } from 'vite-plus/test';
import de from './de/translation.json';
import en from './en/translation.json';

/**
 * ORISO-Frontend#2974: the read window after an account deletion is set by an admin, from
 * "immediately" to 30 days. The delete dialogs must point to that setting and name no night.
 */
describe.each(['adviceSeekers.delete.effectNightly', 'tenants.delete.effectNightly'] as const)('%s', (key) => {
    it('points to the configured read window in German', () => {
        expect(de[key]).toContain('eingestellten Lesefrist nach Kontolöschung');
        expect(de[key]).not.toMatch(/Nacht|Nächte/i);
    });

    it('points to the configured read window in English', () => {
        expect(en[key]).toContain('configured read window after account deletion');
        expect(en[key]).not.toMatch(/night/i);
    });
});
