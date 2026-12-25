import { describe, expect, it } from 'vite-plus/test';
import { changeRule, clientPolicy, toRows } from './handoverPolicies';
import { handoverExample } from './handoverStoryData';

describe('handover policy adapter', () => {
    const code = 'ADVICE_REQUESTED';
    const policies = handoverExample(
        [{ code, label: 'Advice', enabled: true, accessAllowed: true, clientConsentRequired: true }],
        true,
    );
    it.each(['ADVICE_REQUESTED', 'PLANNED_ABSENCE', 'UNPLANNED_ABSENCE', 'ASSIGNMENT_ENDED'])(
        'offers all seven shipped texts for %s',
        (reason) => {
            const sample = handoverExample([
                { code: reason, label: reason, enabled: true, clientConsentRequired: true },
            ]);
            const texts = sample.reasons[reason].clientNotificationTemplates.value;
            ['de', 'en', 'fr', 'ru', 'tr', 'uk', 'ti'].forEach((language) => {
                expect(texts[language]).toContain('{{newAdvisor}}');
                if (reason === 'ADVICE_REQUESTED') expect(texts[language]).toContain('{{duration}}');
            });
        },
    );
    it('initializes the optional duration when the admin edits the displayed default', () => {
        const reason = { ...policies.reasons[code], maxAccessDurationMinutes: undefined };
        const updated = changeRule({ reasons: { [code]: reason } }, code, 'maxAccessDurationMinutes', 'edit', {
            ...toRows(policies)[0],
            maxAccessDurationMinutes: 195,
        });
        expect(updated.reasons[code].maxAccessDurationMinutes).toEqual({
            value: 195,
            mode: 'SUGGESTED',
            inherited: false,
        });
    });
    it('keeps older responses informational and distinguishes a deliberate silent choice', () => {
        const reason = policies.reasons[code];
        const value = { value: 'NONE', mode: 'SUGGESTED' } as const;
        expect(clientPolicy({ ...reason, clientConsent: value }).value).toBe('NONE');
        expect(clientPolicy({ ...reason, clientConsent: { ...value, silent: true } }).value).toBe('SILENT');
    });
});
