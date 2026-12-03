import { describe, expect, it } from 'vite-plus/test';
import en from '../../../locales/en/translation.json';
import de from '../../../locales/de/translation.json';
import {
    CASE_HANDOVER_AUDIT_OUTCOMES,
    CASE_HANDOVER_STATUSES,
    auditOutcomeColor,
    auditOutcomeTranslationKey,
    statusColor,
    statusTranslationKey,
} from './caseHandoverLogLabels';

const locales = { en, de } as Record<string, Record<string, string>>;

// A-W9 (Dev flow test, 30 Nov): the log showed raw enum values such as PENDING_CLIENT_CONSENT,
// ACCESS_GRANTED and RECIPIENT_DECLINED. Every value the UserService writes needs a label.
describe('case handover log labels', () => {
    it.each(Object.keys(locales))('has a %s label for every status the UserService writes', (lang) => {
        const missing = CASE_HANDOVER_STATUSES.filter((status) => !locales[lang][statusTranslationKey(status)]);
        expect(missing).toEqual([]);
    });

    it.each(Object.keys(locales))('has a %s label for every audit outcome the UserService writes', (lang) => {
        const missing = CASE_HANDOVER_AUDIT_OUTCOMES.filter(
            (outcome) => !locales[lang][auditOutcomeTranslationKey(outcome)],
        );
        expect(missing).toEqual([]);
    });

    it('colours by meaning: waiting gold, granted green, declined red', () => {
        expect(statusColor('PENDING_CLIENT_CONSENT')).toBe('gold');
        expect(statusColor('GRANTED')).toBe('green');
        expect(statusColor('RECIPIENT_DECLINED')).toBe('red');
        expect(auditOutcomeColor('ACCESS_GRANTED')).toBe('green');
        expect(auditOutcomeColor('RECIPIENT_DECLINED')).toBe('red');
        expect(statusColor('GRANTED_PENDING_CLIENT_OPTOUT')).toBe('blue');
    });

    it('keeps an unknown or missing value grey', () => {
        expect(statusColor('SOMETHING_NEW')).toBe('default');
        expect(auditOutcomeColor('SOMETHING_NEW')).toBe('default');
        expect(auditOutcomeColor(null)).toBe('default');
    });
});
