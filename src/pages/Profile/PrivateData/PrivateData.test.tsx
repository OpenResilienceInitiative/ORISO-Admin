import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { snackbar } from '../../../components/Snackbar';
import { PrivateData } from '.';

const mocks = vi.hoisted(() => ({ fetchData: vi.fn() }));

vi.mock('react-i18next', async (importOriginal) => {
    const t = (key: string) => key;
    return { ...(await importOriginal<object>()), useTranslation: () => ({ t }) };
});
vi.mock('../../../api/fetchData', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    fetchData: mocks.fetchData,
}));
vi.mock('../../../hooks/useUserData.hook', () => ({
    USER_DATA_KEY: 'USER_DATA',
    useUserData: () => ({
        data: { firstName: 'Ada', lastName: 'Example', email: 'ada@example.org' },
        isLoading: false,
    }),
}));

beforeAll(async () => {
    if (!i18next.isInitialized) await i18next.init({ lng: 'en', resources: {} });
});

describe('PrivateData: a rejected save says why and keeps the entries (#1476)', () => {
    const error = vi.spyOn(snackbar, 'error');

    beforeEach(() => {
        error.mockClear();
        mocks.fetchData.mockReset();
    });

    it.each([
        ['400', new Response(null, { status: 400 }), 'message.error.save.rejected'],
        ['500', new Error('API call error: 500 '), 'message.error.save.unreachable'],
        ['network', new TypeError('Failed to fetch'), 'message.error.save.unreachable'],
    ])('%s', async (_name, rejection, message) => {
        mocks.fetchData.mockRejectedValue(rejection);
        const user = userEvent.setup();
        render(
            <QueryClientProvider client={new QueryClient()}>
                <PrivateData />
            </QueryClientProvider>,
        );

        await user.click(screen.getByRole('button', { name: 'edit' }));
        const email = screen.getByDisplayValue('ada@example.org');
        await user.clear(email);
        await user.type(email, 'new@example.org');
        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));

        await waitFor(() =>
            expect(error).toHaveBeenCalledWith({ message: 'message.error.save.title', description: message }),
        );
        expect(screen.getByRole('button', { name: 'card.edit.save' })).toBeInTheDocument();
        expect(screen.getByDisplayValue('new@example.org')).toBeEnabled();
    });

    it('shows a taken e-mail address (409) on its field', async () => {
        mocks.fetchData.mockRejectedValue(new Response(null, { status: 409 }));
        const user = userEvent.setup();
        render(
            <QueryClientProvider client={new QueryClient()}>
                <PrivateData />
            </QueryClientProvider>,
        );

        await user.click(screen.getByRole('button', { name: 'edit' }));
        const email = screen.getByDisplayValue('ada@example.org');
        await user.clear(email);
        await user.type(email, ' new@example.org ');
        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));

        await waitFor(() =>
            expect(screen.getByDisplayValue('new@example.org')).toHaveAttribute('aria-invalid', 'true'),
        );
        expect(await screen.findByText('message.error.EMAIL_NOT_AVAILABLE')).toBeInTheDocument();
        expect(screen.getByDisplayValue('new@example.org')).toHaveFocus();
        // Sent as checked: without the blanks.
        expect(JSON.parse(mocks.fetchData.mock.calls[0][0].bodyData)).toMatchObject({ email: 'new@example.org' });
    });
});
