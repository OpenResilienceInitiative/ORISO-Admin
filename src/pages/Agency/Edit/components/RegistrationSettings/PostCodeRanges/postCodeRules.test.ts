import { describe, expect, it } from 'vitest';
import { isFiveDigitPostcode, isOrderedRange } from './postCodeRules';

describe('postcode range rules', () => {
    it.each(['10115', '00000', '99999'])('accepts the five-digit postcode %s', (value) => {
        expect(isFiveDigitPostcode(value)).toBe(true);
    });

    it.each(['1011', '101155', '1011a', ' 10115', '', undefined, null, 10115])('rejects %s', (value) => {
        expect(isFiveDigitPostcode(value)).toBe(false);
    });

    it('accepts a range whose start is before or equal to its end', () => {
        expect(isOrderedRange('10115', '10179')).toBe(true);
        expect(isOrderedRange('10965', '10965')).toBe(true);
    });

    it('rejects a range whose start comes after its end', () => {
        expect(isOrderedRange('20000', '10000')).toBe(false);
    });

    it('leaves incomplete values to the five-digit rule', () => {
        expect(isOrderedRange('2000', '10000')).toBe(true);
        expect(isOrderedRange('20000', '')).toBe(true);
    });
});
