import { describe, expect, it } from 'vite-plus/test';
import de from './de/translation.json';
import en from './en/translation.json';

/**
 * T-W8 (Dev flow test, 30 Nov): the counselling centre's picker lists topics, but its label said
 * "Department(s)". A department is the pairing of a centre and a topic (ADR-014); what is picked
 * here is the topic, so the field says so.
 */
describe('counselling centre topic picker label', () => {
    it('calls the picked items topics', () => {
        expect(en['agency.edit.settings.departments']).toBe('Topics');
        expect(de['agency.edit.settings.departments']).toBe('Themen');
    });
});
