import { describe, expect, it } from 'vite-plus/test';
import de from './de/translation.json';
import en from './en/translation.json';

/**
 * ORISO-Frontend#2974: the delete dialogs must say what UserService does. Advice seeker accounts go
 * after the read window an admin sets ("immediately" to 30 days), counsellor accounts after a fixed
 * window in a nightly run, and a Träger only after all its accounts. So no dialog promises one night
 * for everything, and none names a configurable number.
 */
describe('adviceSeekers.delete.effectNightly', () => {
    const key = 'adviceSeekers.delete.effectNightly';

    it('points to the configured read window in German', () => {
        expect(de[key]).toContain('eingestellten Lesefrist nach Kontolöschung');
        expect(de[key]).not.toMatch(/Nacht|Nächte/i);
    });

    it('points to the configured read window in English', () => {
        expect(en[key]).toContain('configured read window after account deletion');
        expect(en[key]).not.toMatch(/night/i);
    });
});

describe('tenants.delete.effectNightly', () => {
    const key = 'tenants.delete.effectNightly';

    it('says in German that it takes several nights and the Träger goes last', () => {
        expect(de[key]).toContain('über mehrere Nächte');
        expect(de[key]).toContain('zuletzt der Träger selbst');
        expect(de[key]).toContain('eingestellten Lesefrist nach Kontolöschung');
        expect(de[key]).not.toMatch(/nächsten Nacht|Nach Ablauf|\d/i);
    });

    it('says in English that it takes several nights and the provider goes last', () => {
        expect(en[key]).toContain('over several nights');
        expect(en[key]).toContain('the provider itself last');
        expect(en[key]).toContain('configured read window after account deletion');
        expect(en[key]).not.toMatch(/next night|Once the|\d/i);
    });
});

describe('agency.delete.effectNightly', () => {
    const key = 'agency.delete.effectNightly';

    it('tells the different times apart in German', () => {
        expect(de[key]).toContain('Gruppenchats werden sofort gelöscht');
        expect(de[key]).toContain('eingestellten Lesefrist nach Kontolöschung');
        expect(de[key]).toContain('Konten von Beratenden, die nur zu ihr gehören, nach ein paar Tagen');
        expect(de[key]).toMatch(/die ihr Konto behalten, werden in der nächsten Nacht/);
        expect(de[key]).not.toMatch(/nächsten Nacht wird alles|\d/i);
    });

    it('tells the different times apart in English', () => {
        expect(en[key]).toContain('Group chats are deleted at once');
        expect(en[key]).toContain('configured read window after account deletion');
        expect(en[key]).toContain('accounts of counsellors who belong only to it after a few days');
        expect(en[key]).toMatch(/who keep their account are deleted the next night/);
        expect(en[key]).not.toMatch(/next night everything|\d/i);
    });
});

describe('agency.delete.outcome.complete', () => {
    const key = 'agency.delete.outcome.complete';

    it('does not promise the rest for the next night', () => {
        expect(de[key]).toContain('nach und nach');
        expect(de[key]).not.toMatch(/Nacht|Nächte/i);
        expect(en[key]).toContain('step by step');
        expect(en[key]).not.toMatch(/night/i);
    });
});
