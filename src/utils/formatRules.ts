import type { Rule } from './consultantCredentialRules';
import { isText, trimBlank, type FieldValue } from './formRules';

/**
 * Format and range rules (ORISO-Admin#1479), used on every path of an entity. An empty value always
 * passes: whether a field is mandatory is the required rule's business (see `formRules.ts`).
 */

type Translate = (key: string, options?: Record<string, string | number>) => string;

const isEmpty = (value: FieldValue) => value === undefined || value === null || trimBlank(value) === '';

/** The object form of a rule, as opposed to the one computed from the form instance. */
type ValueRule = Exclude<Rule, (form: never) => object>;

const check = (isValid: (value: FieldValue) => boolean, message: string): ValueRule => ({
    validator: (_rule, value: FieldValue) =>
        isEmpty(value) || isValid(value) ? Promise.resolve() : Promise.reject(new Error(message)),
});

const trimmed = (value: FieldValue) => (isText(value) ? value.trim() : value);

/** TenantService limits for the Träger's name and slogan. */
export const TENANT_NAME_MAX_LENGTH = 40;
export const TENANT_SLOGAN_MAX_LENGTH = 40;
/** One DNS label. */
export const SUBDOMAIN_MAX_LENGTH = 63;

/** A German postcode: exactly five digits. */
export const isFiveDigitPostcode = (value: FieldValue): boolean => isText(value) && /^\d{5}$/.test(value);

export const postcodeRules = (t: Translate, { stored }: { stored?: string } = {}): Rule[] => [
    check((value) => (Boolean(stored) && value === stored) || isFiveDigitPostcode(value), t('agency.postcode.minimum')),
];

/** For the `Form.List` of postcode ranges: "only these postcodes" needs at least one. */
export const postcodeRangeListRules = (t: Translate): Required<Pick<ValueRule, 'validator'>>[] => [
    {
        validator: (_rule, rows?: object[]) =>
            rows?.length ? Promise.resolve() : Promise.reject(new Error(t('agency.postcode.rangeRequired'))),
    },
];

/** For `normalize` on an e-mail field: what was checked (without blanks) is also what gets sent. */
export const trimEmail = (value: FieldValue) => trimmed(value);

/**
 * antd's own e-mail check: accepts plus addresses and internationalised names. An unchanged `stored`
 * value stays saveable, so that an old record does not block the other fields of its card.
 */
export const emailRules = (t: Translate, { stored }: { stored?: FieldValue } = {}): Rule[] => [
    {
        type: 'email',
        transform: (value: FieldValue) => (stored && trimmed(value) === trimmed(stored) ? '' : trimmed(value)),
        message: t('message.error.email.incorrect'),
    },
];

/** A mail sender may also carry a display name: `Name <a@example.org>`. */
export const mailSenderRules = (t: Translate, { stored }: { stored?: string } = {}): Rule[] => [
    {
        type: 'email',
        transform: (value: FieldValue) => {
            const text = trimmed(value);
            if (stored && text === trimmed(stored)) return '';
            return isText(text) ? /^[^<>]*<([^<>]+)>$/.exec(text)?.[1] ?? text : text;
        },
        message: t('message.error.email.incorrect'),
    },
];

/**
 * A whole number of at least `min` (and at most `max`). `stored` is the value already saved, which
 * stays saveable so that an old record does not block the other fields of its card.
 */
export const integerRangeRules = (
    t: Translate,
    { min, max, stored, message }: { min: number; max?: number; stored?: FieldValue; message?: string },
): Rule[] => {
    const fallback =
        max === undefined ? t('form.errors.integerMin', { min }) : t('form.errors.integerRange', { min, max });
    return [
        check((value) => {
            const number = Number(value);
            if (stored !== undefined && stored !== null && number === Number(stored)) return true;
            return Number.isInteger(number) && number >= min && (max === undefined || number <= max);
        }, message ?? fallback),
    ];
};

/** At most `max` characters; an already stored longer value only has to fit once it is changed. */
export const maxLengthRules = (t: Translate, max: number, { stored }: { stored?: string } = {}): Rule[] => [
    check((value) => String(value).length <= max || value === stored, t('form.errors.maxLength', { max })),
];

/** The same host rule as UserService: a full public domain name. */
const FQDN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?\.?$/i;

const isPublicHttpsUrl = (value: string) => {
    try {
        const url = new URL(value.trim());
        return (
            url.protocol === 'https:' &&
            FQDN.test(url.hostname) &&
            !url.username &&
            !url.password &&
            !url.port &&
            !url.search &&
            !url.hash
        );
    } catch {
        return false;
    }
};

export const httpsUrlRules = (t: Translate, { stored }: { stored?: string } = {}): Rule[] => [
    check(
        (value) => (Boolean(stored) && value === stored) || (isText(value) && isPublicHttpsUrl(value)),
        t('serviceNotices.httpsRequired'),
    ),
];

const localDate = (date: Date) =>
    [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');

/** For a `YYYY-MM-DD` value of a date input. The date already saved stays saveable after it has passed. */
export const notInPastRule = (
    t: Translate,
    { stored, now = () => new Date() }: { stored?: string; now?: () => Date } = {},
): Rule => check((value) => value === stored || String(value) >= localDate(now()), t('serviceNotices.dateInPast'));

/** For `HH:mm` values of one day; the server refuses a window that does not end after its start. */
export const endAfterStartRule =
    (t: Translate, startField: string): Rule =>
    ({ getFieldValue }) => {
        return check((end) => {
            const start = getFieldValue(startField);
            return !start || String(end) > String(start);
        }, t('serviceNotices.endAfterStart'));
    };
