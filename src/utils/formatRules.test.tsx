import { render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it } from 'vite-plus/test';
import {
    emailRules,
    endAfterStartRule,
    httpsUrlRules,
    integerRangeRules,
    mailSenderRules,
    maxLengthRules,
    notInPastRule,
    postcodeRangeListRules,
    postcodeRules,
    trimEmail,
} from './formatRules';
import type { Rule } from './consultantCredentialRules';
import { CardEditable } from '../components/CardEditable';
import { MuiFormField } from '../components/mui/MuiFormField';

type FormInstance = NonNullable<ComponentProps<typeof CardEditable>['formProp']>;

const t = (key: string) => key;

/** Runs the rules through the product's own card form and returns the messages shown for `value`. */
const errorsFor = async (rules: Rule[], value: unknown): Promise<string[]> => {
    let form!: FormInstance;
    const Host = () => (
        <CardEditable titleKey="title" editMode>
            {({ form: cardForm }) => {
                form = cardForm;
                return <MuiFormField name="value" rules={rules} />;
            }}
        </CardEditable>
    );
    const view = render(<Host />);
    form.setFieldValue('value', value);
    await form.validateFields().catch(() => undefined);
    const errors = form.getFieldError('value');
    view.unmount();
    return errors;
};

const POSTCODE = ['agency.postcode.minimum'];
const EMAIL = ['message.error.email.incorrect'];

describe('postcodeRules', () => {
    it.each([
        ['10115', []],
        ['00000', []],
        ['', []],
        ['   ', []],
        ['1O115', POSTCODE],
        ['abcde', POSTCODE],
        ['1011', POSTCODE],
        ['101150', POSTCODE],
    ])('%j', async (value, expected) => {
        expect(await errorsFor(postcodeRules(t), value)).toEqual(expected);
    });
});

describe('postcodeRangeListRules', () => {
    const validate = (rows: unknown) => (postcodeRangeListRules(t)[0] as any).validator({}, rows);

    it('accepts at least one row', async () => {
        await expect(validate([{ from: '10000', until: '19999' }])).resolves.toBeUndefined();
    });

    it.each([[[]], [undefined]])('rejects %j', async (rows) => {
        await expect(validate(rows)).rejects.toThrow('agency.postcode.rangeRequired');
    });
});

describe('emailRules', () => {
    it.each([
        ['a@example.org', []],
        ['first.last+tag@sub.example.co.uk', []],
        ['jörg@müller.de', []],
        [' a@example.org ', []],
        ['', []],
        [null, []],
        ['a@example', EMAIL],
        ['a.example.org', EMAIL],
        ['a b@example.org', EMAIL],
        ['Name <a@example.org>', EMAIL],
    ])('%j', async (value, expected) => {
        expect(await errorsFor(emailRules(t), value)).toEqual(expected);
    });
});

describe('mailSenderRules', () => {
    it.each([
        ['noreply@example.org', []],
        ['Beratung <noreply@example.org>', []],
        ['', []],
        ['Beratung <noreply>', EMAIL],
        ['noreply', EMAIL],
    ])('%j', async (value, expected) => {
        expect(await errorsFor(mailSenderRules(t), value)).toEqual(expected);
    });
});

describe('integerRangeRules', () => {
    const atLeast = ['form.errors.integerMin'];
    const between = ['form.errors.integerRange'];

    it.each([
        [1, []],
        [500, []],
        ['25', []],
        [undefined, []],
        [0, atLeast],
        [-3, atLeast],
        [1.5, atLeast],
        ['abc', atLeast],
    ])('minimum only: %j', async (value, expected) => {
        expect(await errorsFor(integerRangeRules(t, { min: 1 }), value)).toEqual(expected);
    });

    it.each([
        ['587', []],
        [65535, []],
        [65536, between],
        [0, between],
        [587.5, between],
    ])('range: %j', async (value, expected) => {
        expect(await errorsFor(integerRangeRules(t, { min: 1, max: 65535 }), value)).toEqual(expected);
    });

    it('keeps a stored value saveable, but no other invalid one', async () => {
        const rules = integerRangeRules(t, { min: 1, stored: 0 });
        expect(await errorsFor(rules, 0)).toEqual([]);
        expect(await errorsFor(rules, -1)).toEqual(atLeast);
    });
});

describe('maxLengthRules', () => {
    it.each([
        ['a'.repeat(40), []],
        ['', []],
        ['a'.repeat(41), ['form.errors.maxLength']],
    ])('%j', async (value, expected) => {
        expect(await errorsFor(maxLengthRules(t, 40), value)).toEqual(expected);
    });

    it('keeps a stored over-long value saveable until it is changed', async () => {
        const stored = 'a'.repeat(50);
        const rules = maxLengthRules(t, 40, { stored });
        expect(await errorsFor(rules, stored)).toEqual([]);
        expect(await errorsFor(rules, `${stored}b`)).toEqual(['form.errors.maxLength']);
    });
});

describe('httpsUrlRules', () => {
    const invalid = ['serviceNotices.httpsRequired'];

    it.each([
        ['https://status.example.org', []],
        ['https://status.example.org/planned', []],
        ['', []],
        ['https://', invalid],
        ['https://intranet', invalid],
        ['http://status.example.org', invalid],
        ['https://user@status.example.org', invalid],
        ['https://status.example.org:8443', invalid],
        ['https://status.example.org/?a=1', invalid],
    ])('%j', async (value, expected) => {
        expect(await errorsFor(httpsUrlRules(t), value)).toEqual(expected);
    });
});

describe('notInPastRule', () => {
    const rules = [notInPastRule(t, { now: () => new Date(2030, 4, 10, 23, 30) })];

    it.each([
        ['2030-05-10', []],
        ['2030-06-01', []],
        ['', []],
        ['2030-05-09', ['serviceNotices.dateInPast']],
    ])('%j', async (value, expected) => {
        expect(await errorsFor(rules, value)).toEqual(expected);
    });
});

describe('endAfterStartRule', () => {
    it.each([
        ['09:00', '10:00', true],
        ['09:00', '', true],
        ['', '10:00', true],
        ['09:00', '09:00', false],
        ['23:00', '01:00', false],
    ])('start %j, end %j', async (start, end, ok) => {
        const rule = (endAfterStartRule(t, 'start') as any)({ getFieldValue: () => start });
        const result = rule.validator({}, end);
        if (ok) await expect(result).resolves.toBeUndefined();
        else await expect(result).rejects.toThrow('serviceNotices.endAfterStart');
    });
});

describe('emailRules with a stored value', () => {
    it.each([
        ['odd@localhost', []],
        ['other@localhost', EMAIL],
        ['a@example.org', []],
    ])('%j', async (value, expected) => {
        expect(await errorsFor(emailRules(t, { stored: 'odd@localhost' }), value)).toEqual(expected);
    });
});

describe('trimEmail', () => {
    it('removes the blanks around an address and leaves other values alone', () => {
        expect(trimEmail(' a@b.de ')).toBe('a@b.de');
        expect(trimEmail(undefined)).toBeUndefined();
    });
});

describe('a value saved before a rule existed (PR 1809 review)', () => {
    it.each([
        ['postcode', postcodeRules(t, { stored: '1O115' }), '1O115', '1O116', POSTCODE],
        [
            'maintenance date',
            notInPastRule(t, { stored: '2000-01-02' }),
            '2000-01-02',
            '2000-01-03',
            ['serviceNotices.dateInPast'],
        ],
        [
            'status URL',
            httpsUrlRules(t, { stored: 'https://intranet' }),
            'https://intranet',
            'https://intranet2',
            ['serviceNotices.httpsRequired'],
        ],
        ['mail sender', mailSenderRules(t, { stored: 'noreply' }), 'noreply', 'noreply2', EMAIL],
    ])('%s stays saveable until it is changed', async (_name, rules, stored, changed, message) => {
        const list = [rules].flat();
        expect(await errorsFor(list, stored)).toEqual([]);
        expect(await errorsFor(list, changed)).toEqual(message);
    });
});
