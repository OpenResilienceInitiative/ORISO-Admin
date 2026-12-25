import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vite-plus/test';
import type { JsonSchema } from '../../addons/addonTypes';
import { snackbar } from '../../components/Snackbar';
import { AddonSettingsForm } from './AddonSettingsForm';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

const schema: JsonSchema = {
    type: 'object',
    required: ['greeting'],
    properties: {
        greeting: { type: 'string', title: 'Greeting', description: 'Shown on top' },
        intro: { type: 'string', title: 'Intro', format: 'textarea' },
        mode: { type: 'string', title: 'Mode', enum: ['simple', 'expert'] },
        showTips: { type: 'boolean', title: 'Show tips' },
        maxTools: { type: 'integer', title: 'Max tools', minimum: 1, maximum: 9 },
    },
};

describe('AddonSettingsForm', () => {
    it('renders one control per schema property with labels and descriptions', () => {
        render(<AddonSettingsForm formId="form" schema={schema} values={{}} onSubmit={vi.fn()} />);

        expect(screen.getByLabelText('Greeting').tagName).toBe('INPUT');
        expect(screen.getByLabelText('Intro').tagName).toBe('TEXTAREA');
        expect(screen.getByRole('switch', { name: 'Show tips' })).toBeInTheDocument();
        expect(screen.getByRole('combobox', { name: 'Mode' })).toBeInTheDocument();
        expect(screen.getByRole('spinbutton', { name: 'Max tools' })).toBeInTheDocument();
        expect(screen.getByText('Shown on top')).toBeInTheDocument();
    });

    it('collects typed values on save', async () => {
        const onSubmit = vi.fn();
        render(
            <AddonSettingsForm
                formId="form"
                schema={schema}
                values={{ greeting: 'Hallo', maxTools: 2 }}
                onSubmit={onSubmit}
            />,
        );

        await userEvent.click(screen.getByRole('switch', { name: 'Show tips' }));
        const maxTools = screen.getByRole('spinbutton', { name: 'Max tools' });
        await userEvent.clear(maxTools);
        await userEvent.type(maxTools, '5');
        fireEvent.click(screen.getByRole('button', { name: 'addons.settings.save' }));

        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ greeting: 'Hallo', showTips: true, maxTools: 5 }));
    });

    it('blocks saving while a required field is empty', async () => {
        const onSubmit = vi.fn();
        render(<AddonSettingsForm formId="form" schema={schema} values={{}} onSubmit={onSubmit} />);

        fireEvent.click(screen.getByRole('button', { name: 'addons.settings.save' }));

        expect(await screen.findByText('addons.validation.required')).toBeInTheDocument();
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it('saves only the agency values set on purpose and keeps the rest inherited', async () => {
        const onSubmit = vi.fn();
        render(
            <AddonSettingsForm
                formId="agency"
                schema={schema}
                values={{ mode: 'expert' }}
                inherited={{ greeting: 'Hallo vom Träger', showTips: true, maxTools: 3 }}
                onSubmit={onSubmit}
            />,
        );

        expect(screen.getByLabelText('Greeting')).toHaveValue('Hallo vom Träger');
        expect(screen.getAllByText('addons.settings.inherited').length).toBeGreaterThan(0);
        const maxTools = screen.getByRole('spinbutton', { name: 'Max tools' });
        await userEvent.clear(maxTools);
        await userEvent.type(maxTools, '4');
        fireEvent.click(screen.getByRole('button', { name: 'addons.settings.save' }));

        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ mode: 'expert', maxTools: 4 }));
    });

    it('turns an agency value back into the inherited one', async () => {
        const onSubmit = vi.fn();
        render(
            <AddonSettingsForm
                formId="agency"
                schema={schema}
                values={{ greeting: 'Eigener Text' }}
                inherited={{ greeting: 'Hallo vom Träger' }}
                onSubmit={onSubmit}
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'addons.settings.useInherited' }));
        expect(screen.getByLabelText('Greeting')).toHaveValue('Hallo vom Träger');
        fireEvent.click(screen.getByRole('button', { name: 'addons.settings.save' }));

        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({}));
    });

    it('keeps stored values of properties the form cannot edit', async () => {
        const onSubmit = vi.fn();
        const withObject: JsonSchema = {
            type: 'object',
            properties: {
                greeting: { type: 'string', title: 'Greeting' },
                layout: { type: 'object' },
                tags: { type: 'array' },
            },
        };
        render(
            <AddonSettingsForm
                formId="form"
                schema={withObject}
                values={{ greeting: 'Hallo', layout: { columns: 2 }, tags: ['a'], removed: 'gone' }}
                onSubmit={onSubmit}
            />,
        );

        await userEvent.clear(screen.getByLabelText('Greeting'));
        await userEvent.type(screen.getByLabelText('Greeting'), 'Moin');
        fireEvent.click(screen.getByRole('button', { name: 'addons.settings.save' }));

        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith({ greeting: 'Moin', layout: { columns: 2 }, tags: ['a'] }),
        );
    });

    it('says so when the add-on has no settings', () => {
        render(<AddonSettingsForm formId="form" schema={null} values={{}} onSubmit={vi.fn()} />);
        expect(screen.getByText('addons.settings.none')).toBeInTheDocument();
    });

    it('focuses the missing field on an empty save', async () => {
        const toast = vi.spyOn(snackbar, 'error');
        const onSubmit = vi.fn();
        render(<AddonSettingsForm formId="form" schema={schema} values={{}} onSubmit={onSubmit} />);

        fireEvent.click(screen.getByRole('button', { name: 'addons.settings.save' }));

        await waitFor(() => expect(screen.getByLabelText('Greeting')).toHaveFocus());
        expect(toast).toHaveBeenCalledWith({
            message: 'form.errors.notSaved',
            description: expect.stringContaining('Greeting'),
        });
        expect(onSubmit).not.toHaveBeenCalled();
    });
});
