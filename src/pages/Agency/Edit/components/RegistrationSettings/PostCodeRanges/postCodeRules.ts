import { isFiveDigitPostcode } from '../../../../../../utils/formatRules';

import type { FieldValue } from '../../../../../../utils/formRules';

export { isFiveDigitPostcode };

/**
 * "Von" must not come after "Bis". Only judged once both are valid postcodes;
 * an incomplete value is reported by the five-digit rule instead.
 */
export const isOrderedRange = (from: FieldValue, until: FieldValue): boolean =>
    !isFiveDigitPostcode(from) || !isFiveDigitPostcode(until) || String(from) <= String(until);
