import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vite-plus/test';
import { NameAndSlogan } from '.';

const mutate = vi.hoisted(() => vi.fn());

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('../../../../../hooks/useTenantAppearanceFormData', () => ({
    useTenantAppearanceFormData: () => ({
        data: { name: 'A name saved before the limit of forty characters', content: { claim: { de: 'Hilfe' } } },
        isLoading: false,
        mutate,
    }),
}));

describe('NameAndSlogan with a stored name over the limit', () => {
    it('still saves a change of the slogan', async () => {
        const user = userEvent.setup();
        render(<NameAndSlogan tenantId="1" />);

        await user.click(screen.getByRole('button', { name: 'edit' }));
        await user.type(screen.getByDisplayValue('Hilfe'), '!');
        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));

        await waitFor(() => expect(mutate).toHaveBeenCalled());
    });
});
