import { describe, expect, it } from 'vite-plus/test';
import { changeRule, clientPolicy, toRows } from './handoverPolicies';
import { handoverExample } from './handoverStoryData';

describe('handover policy adapter', () => {
    const code = 'ADVICE_REQUESTED';
    const policies = handoverExample(
        [{ code, label: 'Advice', enabled: true, accessAllowed: true, clientConsentRequired: true }],
        true,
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
