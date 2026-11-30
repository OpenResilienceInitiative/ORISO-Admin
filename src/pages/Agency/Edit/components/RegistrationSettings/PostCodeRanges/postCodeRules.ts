/** A German postcode: exactly five digits. */
export const isFiveDigitPostcode = (value: unknown): boolean => typeof value === 'string' && /^\d{5}$/.test(value);

/**
 * "Von" must not come after "Bis". Only judged once both are valid postcodes;
 * an incomplete value is reported by the five-digit rule instead.
 */
export const isOrderedRange = (from: unknown, until: unknown): boolean =>
    !isFiveDigitPostcode(from) || !isFiveDigitPostcode(until) || String(from) <= String(until);
