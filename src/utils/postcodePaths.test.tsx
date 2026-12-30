import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps, ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { CardEditable } from '../components/CardEditable';
import { CreateAgencyModal } from '../components/CreateAgencyModal';
import { ContactSettings } from '../pages/Agency/Edit/components/ContactSettings';
import { AgencyGeneralInformation } from '../pages/Agency/Edit/components/GeneralInformation';
import { PostCodeRanges } from '../pages/Agency/Edit/components/RegistrationSettings/PostCodeRanges';
import { ResponsibleSettings } from '../pages/Agency/Edit/components/ResponsibleSettings';

vi.mock('react-i18next', async (importOriginal) => {
    const t = (key: string) => key;
    const i18n = { language: 'de', t };
    return {
        ...(await importOriginal<typeof import('react-i18next')>()),
        useTranslation: Object.assign(() => Object.assign([t, i18n], { t, i18n }), {}),
    };
});

const mutate = vi.fn();
vi.mock('../hooks/useAgencyUpdate', () => ({ useAgencyUpdate: () => ({ mutate, isPending: false }) }));

let form!: NonNullable<ComponentProps<typeof CardEditable>['formProp']>;
const InForm = ({ children, initialValues }: { children: ReactElement; initialValues?: Record<string, unknown> }) => (
    <QueryClientProvider client={new QueryClient()}>
        <CardEditable titleKey="title" initialValues={initialValues} editMode>
            {({ form: cardForm }) => {
                form = cardForm;
                return children;
            }}
        </CardEditable>
    </QueryClientProvider>
);

const errorsAfter = async (name: (string | number)[], value: string) => {
    form.setFieldValue(name, value);
    await form.validateFields([name]).catch(() => undefined);
    return form.getFieldError(name);
};

const paths: Array<[string, ReactElement, (string | number)[], object?]> = [
    ['general information and setup page', <AgencyGeneralInformation asFields />, ['postcode']],
    [
        'responsible contact',
        <ResponsibleSettings />,
        ['dataProtection', 'agencyDataProtectionResponsibleContact', 'postcode'],
    ],
    [
        'data protection officer',
        <ContactSettings type="DATA_PROTECTION_OFFICER" />,
        ['dataProtection', 'dataProtectionOfficerContact', 'postcode'],
    ],
    [
        'alternative representative',
        <ContactSettings type="ALTERNATIVE_REPRESENTATIVE" />,
        ['dataProtection', 'alternativeDataProtectionRepresentativeContact', 'postcode'],
    ],
];

describe('agency postcode on every path', () => {
    beforeEach(() => mutate.mockClear());

    it.each(paths)('%s', async (_name, element, name) => {
        render(<InForm>{element}</InForm>);
        expect(await errorsAfter(name, 'abcde')).toEqual(['agency.postcode.minimum']);
        expect(await errorsAfter(name, '')).toEqual(['form.errors.required']);
        expect(await errorsAfter(name, '   ')).toEqual(['form.errors.required']);
        expect(await errorsAfter(name, '10115')).toEqual([]);
    });

    it('postcode ranges: five digits per field and at least one row', async () => {
        render(
            <InForm initialValues={{ postCodes: [{ from: '10000', until: '19999' }] }}>
                <PostCodeRanges />
            </InForm>,
        );
        expect(await errorsAfter(['postCodes', 0, 'from'], '1O000')).toEqual(['agency.postcode.minimum']);
        form.setFieldValue(['postCodes', 0, 'from'], '10000');
        fireEvent.click(screen.getByRole('button', { name: 'agency.form.registrationSettings.removePostCode' }));
        await expect(form.validateFields()).rejects.toBeDefined();
        expect(await screen.findByText('agency.postcode.rangeRequired')).toBeInTheDocument();
    });

    it('quick-create modal sends nothing for a postcode with letters', async () => {
        render(
            <QueryClientProvider client={new QueryClient()}>
                <CreateAgencyModal tenantId={1} onSuccess={vi.fn()} />
            </QueryClientProvider>,
        );
        fireEvent.click(screen.getByRole('button', { name: /counselor.form.createAgency.button/ }));
        fireEvent.change(screen.getByRole('textbox', { name: /general_information.name/ }), {
            target: { value: 'Nord' },
        });
        fireEvent.change(screen.getByRole('textbox', { name: /address.city/ }), { target: { value: 'Berlin' } });
        const postcode = screen.getByRole('textbox', { name: /address.postcode/ });
        fireEvent.change(postcode, { target: { value: '1O115' } });
        fireEvent.click(screen.getByRole('button', { name: 'counselor.form.createAgency.confirm' }));
        expect(await screen.findByText('agency.postcode.minimum')).toBeInTheDocument();
        expect(mutate).not.toHaveBeenCalled();

        fireEvent.change(postcode, { target: { value: '10115' } });
        fireEvent.click(screen.getByRole('button', { name: 'counselor.form.createAgency.confirm' }));
        await waitFor(() => expect(mutate).toHaveBeenCalled());
    });
});
