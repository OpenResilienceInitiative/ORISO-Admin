import { describe, expect, it } from 'vitest';
import { getEnforcedOnFields, getForcedOffFields } from './permissionsSettingsUtils';

describe('keeping a live-chat guest account is opt-in (ORISO-Frontend#2798)', () => {
    it('is forced off with the live chat family, but never forced on', () => {
        const field = 'featureLiveChatAccountConversionEnabled';
        expect(getForcedOffFields({ anonymousChat: false }).has(field)).toBe(true);
        expect(getEnforcedOnFields({ anonymousChat: true }).has(field)).toBe(false);
    });
});
