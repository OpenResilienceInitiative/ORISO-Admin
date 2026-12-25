import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { TranslatableFormField } from '.';
import { CardEditable } from '../CardEditable';
import { FormInputField } from '../FormInputField';
import { snackbar } from '../Snackbar';

vi.mock('../../hooks/useTenantAdminData.hook', () => ({
    useTenantAdminData: () => ({ data: { settings: { activeLanguages: ['de', 'en'] } } }),
}));

afterEach(() => vi.restoreAllMocks());

describe('a required field missing in a hidden language', () => {
    it('is named with its language, shown and focused', async () => {
        const toast = vi.spyOn(snackbar, 'error');
        const user = userEvent.setup({ delay: null });
        const onSave = vi.fn();
        render(
            <CardEditable titleKey="title" editMode onSave={onSave} initialValues={{ name: { de: 'Schulden' } }}>
                <TranslatableFormField name="name">
                    <FormInputField labelKey="topic.name" required />
                </TranslatableFormField>
            </CardEditable>,
        );

        await user.click(screen.getByRole('button', { name: /save|card\.edit\.save/i }));

        await waitFor(() => expect(toast).toHaveBeenCalled());
        expect(toast.mock.calls[0][0]).toMatchObject({
            description: expect.stringMatching(/\((language\.en|English)\)/),
        });
        await waitFor(() => expect(document.getElementById('name_en')).toHaveFocus());
        expect(onSave).not.toHaveBeenCalled();
        expect(document.getElementById('name_en')?.closest('.ant-form-item')?.className).toMatch(/activeLanguage/);
    });
});
