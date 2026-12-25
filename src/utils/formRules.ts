import type { Rule } from './consultantCredentialRules';

/** What an antd form field can hold. */
export type FieldValue = string | number | bigint | boolean | { toString(): string } | null | undefined;

/** Only a primitive string is identical to its own string form. */
export const isText = (value: FieldValue): value is string => String(value) === value;

/** `"   "` is not a value: a blank string counts as empty, other values pass through untouched. */
export const trimBlank = (value: FieldValue) => (isText(value) && value.trim() === '' ? '' : value);

/** The one required rule. Every field that shows the required mark gets exactly this. */
export const requiredRule = (message: string): Rule => ({ required: true, message, transform: trimBlank });

/**
 * A field's `required` prop and its rules cannot drift apart: the prop adds the rule, and a required
 * rule the caller wrote itself also rejects blank strings.
 */
export const withRequiredRule = (rules: Rule[] | undefined, required: boolean | undefined, message: string): Rule[] => {
    let hasOwnRequired = false;
    const own = (rules || []).map((rule) => {
        if (rule instanceof Function || !rule.required) return rule;
        hasOwnRequired = true;
        return 'transform' in rule && rule.transform ? rule : { ...rule, transform: trimBlank };
    });
    return required && !hasOwnRequired ? [requiredRule(message), ...own] : own;
};

/** Required by prop or by rule: announced to assistive technology. The visible mark follows the prop only. */
export const isRequiredField = (rules: Rule[] | undefined, required: boolean | undefined): boolean =>
    Boolean(required) || (rules || []).some((rule) => !(rule instanceof Function) && Boolean(rule.required));

/** Appends the required mark to a visible label, once (some translations already carry it). */
export const requiredLabel = (label: string, required: boolean | undefined): string =>
    required && label && !label.trimEnd().endsWith('*') ? `${label} *` : label;
