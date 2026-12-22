import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import i18n from '../../../i18n';
import { getPlatformLegalNote, updatePlatformLegalNote } from '../../../api/tenant/platformLegalNote';
import { useUserRoles } from '../../../hooks/useUserRoles.hook';
import { PlatformLegalNoteCardContainer } from '.';

vi.mock('../../../api/tenant/platformLegalNote', () => ({
    getPlatformLegalNote: vi.fn(),
    updatePlatformLegalNote: vi.fn(),
}));
vi.mock('../../../hooks/useUserRoles.hook', () => ({ useUserRoles: vi.fn() }));
vi.mock('../../../hooks/useAdminFeedback', () => ({
    useAdminFeedback: () => ({ notification: { success: vi.fn(), error: vi.fn() } }),
}));

const asSuperAdmin = (isSuperAdmin: boolean) =>
    vi.mocked(useUserRoles).mockReturnValue({ isSuperAdmin } as ReturnType<typeof useUserRoles>);

const renderContainer = (client = new QueryClient()) =>
    render(
        <QueryClientProvider client={client}>
            <PlatformLegalNoteCardContainer />
        </QueryClientProvider>,
    );

const imprint = () => screen.getByRole('textbox', { name: 'Plattform-Impressum' });

beforeEach(async () => {
    vi.resetAllMocks();
    asSuperAdmin(true);
    vi.mocked(getPlatformLegalNote).mockResolvedValue({ imprint: { de: 'Alt.' }, dataProtection: {} });
    await i18n.changeLanguage('de');
});

it('does not read the note for other admins', () => {
    asSuperAdmin(false);
    renderContainer();

    expect(getPlatformLegalNote).not.toHaveBeenCalled();
});

it('keeps the draft when saving fails', async () => {
    vi.mocked(updatePlatformLegalNote).mockRejectedValue(new Error('offline'));
    renderContainer();

    await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
    await userEvent.clear(imprint());
    await userEvent.type(imprint(), 'Neu.');
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Speichern' })).toBeInTheDocument());
    expect(imprint()).toHaveValue('Neu.');
});

it('keeps the draft when newer notes arrive while editing, and shows them after cancelling', async () => {
    const client = new QueryClient();
    renderContainer(client);

    await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
    await userEvent.clear(imprint());
    await userEvent.type(imprint(), 'Neu.');

    vi.mocked(getPlatformLegalNote).mockResolvedValue({ imprint: { de: 'Fremd.' }, dataProtection: {} });
    await act(async () => {
        await client.invalidateQueries();
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
    });

    expect(imprint()).toHaveValue('Neu.');
    await userEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(imprint()).toHaveValue('Fremd.'));
});

it('shows newer notes while nobody is editing', async () => {
    const client = new QueryClient();
    renderContainer(client);
    await waitFor(() => expect(imprint()).toHaveValue('Alt.'));

    vi.mocked(getPlatformLegalNote).mockResolvedValue({ imprint: { de: 'Fremd.' }, dataProtection: {} });
    await act(async () => {
        await client.invalidateQueries();
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
    });

    await waitFor(() => expect(imprint()).toHaveValue('Fremd.'));
});

it('keeps the draft when newer notes arrived while editing and saving then fails', async () => {
    let fail: (error: Error) => void = () => {};
    vi.mocked(updatePlatformLegalNote).mockReturnValue(
        new Promise((_resolve, reject) => {
            fail = reject;
        }),
    );
    const client = new QueryClient();
    renderContainer(client);

    await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
    await userEvent.clear(imprint());
    await userEvent.type(imprint(), 'Neu.');
    vi.mocked(getPlatformLegalNote).mockResolvedValue({ imprint: { de: 'Fremd.' }, dataProtection: {} });
    await act(async () => {
        await client.invalidateQueries();
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
    });
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await act(async () => {
        fail(new Error('offline'));
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
    });

    expect(screen.getByRole('button', { name: 'Speichern' })).toBeInTheDocument();
    expect(imprint()).toHaveValue('Neu.');
});
