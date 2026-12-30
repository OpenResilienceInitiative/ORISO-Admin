import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Modal } from 'antd';

const mocks = vi.hoisted(() => ({
    mutate: vi.fn(),
    tenantData: undefined as any,
    appSettings: {} as any,
    sendTenantSmtpTestEmail: vi.fn(),
}));

const t = (key: string) => key;

vi.mock('react-i18next', () => ({
    useTranslation: () => Object.assign([t], { t, i18n: { language: 'de' } }),
}));
vi.mock('../../../../context/useAppConfig', () => ({
    useAppConfigContext: () => ({ settings: mocks.appSettings }),
}));
vi.mock('../../../../hooks/useSingleTenantData', () => ({
    TENANT_QUERY_KEY: 'TENANT',
    useSingleTenantData: () => ({ data: mocks.tenantData, isLoading: false }),
}));
vi.mock('../../../../hooks/useTenantAdminDataMutation.hook', () => ({
    useTenantAdminDataMutation: () => ({ mutate: mocks.mutate }),
}));
vi.mock('../../../../api/tenant/sendTenantSmtpTestEmail', () => ({
    sendTenantSmtpTestEmail: mocks.sendTenantSmtpTestEmail,
}));

// eslint-disable-next-line import/first
import { SmtpSettings } from './index';

const renderCard = () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={queryClient}>
            <SmtpSettings tenantId="1" />
        </QueryClientProvider>,
    );
};

const passwordInput = () => screen.getByLabelText<HTMLInputElement>('tenants.appSettings.smtp.passwordNew');

describe('SmtpSettings (write-only password, #730)', () => {
    beforeEach(() => {
        mocks.mutate.mockReset();
        mocks.sendTenantSmtpTestEmail.mockReset().mockResolvedValue({ status: 204 });
        mocks.appSettings = {
            globalSmtpHost: 'global.example.org',
            globalSmtpUsername: 'global-user',
            globalSmtpPassword: 'global-secret',
        };
        mocks.tenantData = {
            id: 1,
            settings: {
                smtpMode: 'OWN',
                smtp: {
                    enabled: true,
                    host: 'smtp.tenant.org',
                    port: 587,
                    username: 'tenant-user',
                    from: 'tenant@example.org',
                    passwordSet: true,
                },
            },
        };
    });

    it('renders the password field empty and never leaks a stored or global secret', () => {
        renderCard();

        expect(passwordInput()).toBeInTheDocument();
        expect(passwordInput().value).toBe('');
        expect(document.body.innerHTML).not.toContain('global-secret');
    });

    it('shows the stored indicator when a password is set', () => {
        renderCard();

        expect(screen.getByText('tenants.appSettings.smtp.passwordStored')).toBeInTheDocument();
    });

    it('tests only the saved own server without sending a recipient or SMTP secret from the form', async () => {
        renderCard();
        fireEvent.click(screen.getByRole('button', { name: 'tenants.appSettings.smtp.test.button' }));
        await waitFor(() => expect(mocks.sendTenantSmtpTestEmail).toHaveBeenCalledWith('1'));
        expect(mocks.sendTenantSmtpTestEmail.mock.calls[0]).toHaveLength(1);
    });

    it('does not offer a test for platform mode or an unsaved own server', () => {
        mocks.tenantData.settings.smtpMode = 'PLATFORM';
        renderCard();
        expect(screen.getByRole('button', { name: 'tenants.appSettings.smtp.test.button' })).toBeDisabled();
        expect(mocks.sendTenantSmtpTestEmail).not.toHaveBeenCalled();
    });

    it('shows the not-set indicator when no password is stored', () => {
        mocks.tenantData.settings.smtp.passwordSet = false;
        renderCard();

        expect(screen.getByText('tenants.appSettings.smtp.passwordNotSet')).toBeInTheDocument();
    });

    it('treats a legacy backend password value as "stored" without displaying it', () => {
        mocks.tenantData.settings.smtp = {
            enabled: true,
            host: 'smtp.tenant.org',
            password: 'legacy-plaintext',
        };
        renderCard();

        expect(screen.getByText('tenants.appSettings.smtp.passwordStored')).toBeInTheDocument();
        expect(passwordInput().value).toBe('');
        expect(document.body.innerHTML).not.toContain('legacy-plaintext');
    });

    it('saves with a blank password so the backend keeps the stored one', async () => {
        renderCard();

        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.click(screen.getByText('card.edit.save'));

        await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
        const sent = mocks.mutate.mock.calls[0][0];
        expect(sent.settings.smtp.password).toBe('');
        expect(sent.settings.smtp.host).toBe('smtp.tenant.org');
    });

    it('asks for the password again when the mail server changes', async () => {
        renderCard();

        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.change(screen.getByLabelText('tenants.appSettings.smtp.host'), {
            target: { value: 'other.example.org' },
        });

        expect(await screen.findByText('tenants.appSettings.smtp.passwordNewServer')).toBeInTheDocument();
        fireEvent.click(screen.getByText('card.edit.save'));
        expect(await screen.findByText('tenants.appSettings.smtp.ownServerIncomplete')).toBeInTheDocument();
        expect(mocks.mutate).not.toHaveBeenCalled();
    });

    // The e-mail accent colour comes from the Träger's dark accent (Farben), never from a
    // second colour in the mail-server tile (Frank, 11 Dec; ORISO-Frontend#2926).
    it('has no own e-mail accent colour field', () => {
        mocks.tenantData.settings.smtp.emailThemeColor = '#0f3b8f';
        renderCard();

        fireEvent.click(screen.getByRole('button', { name: 'edit' }));

        expect(screen.queryByText('tenants.appSettings.smtp.emailThemeColor')).not.toBeInTheDocument();
        expect(screen.queryByDisplayValue(/0f3b8f/i)).not.toBeInTheDocument();
    });

    it('never sends an e-mail accent colour for an own server', async () => {
        mocks.tenantData.settings.smtp.emailThemeColor = '#0f3b8f';
        renderCard();

        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.change(passwordInput(), { target: { value: 'rotated-secret' } });
        fireEvent.click(screen.getByText('card.edit.save'));

        await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
        expect(mocks.mutate.mock.calls[0][0].settings.smtp).not.toHaveProperty('emailThemeColor');
    });

    it('sends the newly typed password on save', async () => {
        renderCard();

        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.change(passwordInput(), { target: { value: 'rotated-secret' } });
        fireEvent.click(screen.getByText('card.edit.save'));

        await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
        const sent = mocks.mutate.mock.calls[0][0];
        expect(sent.settings.smtp.password).toBe('rotated-secret');
    });

    it('keeps platform SMTP values out of a tenant in platform mode', async () => {
        mocks.tenantData.settings.smtpMode = 'PLATFORM';
        renderCard();

        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.click(screen.getByText('card.edit.save'));

        await waitFor(() => expect(mocks.mutate).toHaveBeenCalled());
        const sent = mocks.mutate.mock.calls[0][0];
        expect(sent.settings.smtpMode).toBe('PLATFORM');
        expect(sent.settings.smtp).toEqual({ enabled: false });
        expect(JSON.stringify(sent.settings.smtp)).not.toContain('smtp.tenant.org');
        expect(JSON.stringify(sent.settings.smtp)).not.toContain('tenant-user');
        expect(JSON.stringify(sent.settings)).not.toContain('global.example.org');
        expect(JSON.stringify(sent.settings)).not.toContain('global-user');
    });

    it.each([0, 65536])('can select PLATFORM and save with a retained invalid OWN port of %i', async (port) => {
        mocks.tenantData.settings.smtp.port = port;
        renderCard();

        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        const portField = screen.getByRole('spinbutton', { name: 'tenants.appSettings.smtp.port' });
        expect(portField).toHaveValue(port);
        fireEvent.click(screen.getByRole('radio', { name: 'tenants.appSettings.smtp.platformMode' }));
        expect(portField).toBeDisabled();
        fireEvent.click(screen.getByText('card.edit.save'));

        await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
        expect(mocks.mutate.mock.calls[0][0].settings).toMatchObject({
            smtpMode: 'PLATFORM',
            smtp: { enabled: false },
        });
        expect(mocks.mutate.mock.calls[0][0].settings.smtp).toEqual({ enabled: false });
        expect(screen.queryByText('tenants.appSettings.smtp.port.invalid')).not.toBeInTheDocument();
    });

    it.each([0, 65536])('still rejects an OWN port of %i without sending a save', async (port) => {
        mocks.tenantData.settings.smtp.port = port;
        renderCard();

        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        const portField = screen.getByRole('spinbutton', { name: 'tenants.appSettings.smtp.port' });
        expect(portField).not.toBeDisabled();
        expect(portField).toBeInvalid();
        // Exercise registered Form rules as well as the native number constraint.
        // A normal button click already stops at native min/max validation.
        fireEvent.submit(portField.closest('form')!);

        expect(await screen.findByText('tenants.appSettings.smtp.ownServerIncomplete')).toBeInTheDocument();
        expect(mocks.mutate).not.toHaveBeenCalled();
    });

    it('refuses to save an incomplete own-server configuration', async () => {
        mocks.tenantData.settings.smtp = { enabled: true, host: 'smtp.tenant.org', passwordSet: false };
        renderCard();

        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.click(screen.getByText('card.edit.save'));

        expect(await screen.findAllByText('tenants.appSettings.smtp.ownServerIncomplete')).not.toHaveLength(0);
        expect(mocks.mutate).not.toHaveBeenCalled();
    });

    it('requires an explicit choice for an unaudited legacy tenant', async () => {
        delete mocks.tenantData.settings.smtpMode;
        renderCard();

        expect(screen.getByText('tenants.appSettings.smtp.legacyModeMissing')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.click(screen.getByText('card.edit.save'));

        expect(await screen.findByText('form.errors.required')).toBeInTheDocument();
        expect(mocks.mutate).not.toHaveBeenCalled();
    });
});

describe('SmtpSettings (tenant mode is independent of platform SMTP)', () => {
    beforeEach(() => {
        mocks.mutate.mockReset();
        mocks.appSettings = { globalSmtpHost: 'global.example.org', globalSmtpFrom: 'platform@example.org' };
        mocks.tenantData = {
            id: 1,
            settings: { smtpMode: 'OWN', smtp: { enabled: true, host: '', passwordSet: false } },
        };
    });

    const inputByName = (name: string) =>
        document.querySelector(`input[name="${name}"], input[id$="${name}"]`) as HTMLInputElement | null;

    it('does not copy platform SMTP values into tenant settings', () => {
        renderCard();

        const values = Array.from(document.querySelectorAll('input')).map((input) => input.value);
        expect(values).not.toContain('global.example.org');
        expect(values).not.toContain('platform@example.org');
    });

    it('keeps own-server fields editable when platform SMTP is disabled', () => {
        mocks.appSettings = { ...mocks.appSettings, globalSmtpEnabled: false };
        renderCard();
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));

        const host = screen.getByRole('textbox', { name: 'tenants.appSettings.smtp.host' });
        expect(host).not.toBeDisabled();
        expect(passwordInput()).not.toBeDisabled();
    });

    it('explains every field and disables the stored-server test for an incomplete server', () => {
        renderCard();

        expect(screen.getByText('tenants.appSettings.smtp.description')).toBeInTheDocument();
        expect(screen.getByText('tenants.appSettings.smtp.host.helpText')).toBeInTheDocument();
        expect(screen.getByText('tenants.appSettings.smtp.from.helpText')).toBeInTheDocument();
        expect(screen.getByText('tenants.appSettings.smtp.passwordNotSet')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'tenants.appSettings.smtp.test.button' })).toBeDisabled();
        expect(inputByName('recipientEmail')).toBeNull();
    });
});

describe('SmtpSettings (SMTP transport confirmation, #1061)', () => {
    beforeEach(() => {
        mocks.mutate.mockReset();
        mocks.appSettings = {};
        mocks.tenantData = {
            id: 1,
            settings: {
                smtpMode: 'OWN',
                smtp: {
                    enabled: true,
                    host: 'smtp.tenant.org',
                    port: 587,
                    secure: false,
                    username: 'tenant-user',
                    from: 'tenant@example.org',
                    passwordSet: true,
                },
            },
        };
    });

    it('saves the standard 587/STARTTLS pair without asking for an override', async () => {
        const confirm = vi.spyOn(Modal, 'confirm');
        renderCard();
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.click(screen.getByText('card.edit.save'));

        await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
        expect(confirm).not.toHaveBeenCalled();
        expect(mocks.mutate.mock.calls[0][0].settings.smtp.nonstandardTransportConfirmed).toBeUndefined();
        confirm.mockRestore();
    });

    it.each([
        [465, false],
        [587, true],
        [2525, false],
    ])('requires an explicit choice before saving port %i with secure=%s', async (port, secure) => {
        mocks.tenantData.settings.smtp.port = port;
        mocks.tenantData.settings.smtp.secure = secure;
        const confirm = vi.spyOn(Modal, 'confirm').mockImplementation(() => ({
            destroy: vi.fn(),
            update: vi.fn(),
        }));
        renderCard();
        expect(screen.getByText('tenants.appSettings.smtp.transportMismatchHint')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.click(screen.getByText('card.edit.save'));

        await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
        expect(mocks.mutate).not.toHaveBeenCalled();
        const choice = confirm.mock.calls[0][0];
        choice.onOk?.();
        expect(mocks.mutate).toHaveBeenCalledTimes(1);
        expect(mocks.mutate.mock.calls[0][0].settings.smtp).toMatchObject({
            port,
            secure,
            nonstandardTransportConfirmed: true,
        });
        confirm.mockRestore();
    });

    it('keeps the form open when the user declines a changed transport combination', async () => {
        const confirm = vi.spyOn(Modal, 'confirm').mockImplementation(() => ({
            destroy: vi.fn(),
            update: vi.fn(),
        }));
        renderCard();
        fireEvent.click(screen.getByRole('button', { name: 'edit' }));
        fireEvent.change(screen.getByRole('spinbutton', { name: 'tenants.appSettings.smtp.port' }), {
            target: { value: '465' },
        });

        expect(await screen.findByText('tenants.appSettings.smtp.transportMismatchHint')).toBeInTheDocument();
        fireEvent.click(screen.getByText('card.edit.save'));
        await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
        act(() => {
            confirm.mock.calls[0][0].onCancel?.();
        });

        expect(mocks.mutate).not.toHaveBeenCalled();
        await waitFor(() =>
            expect(screen.getByRole('spinbutton', { name: 'tenants.appSettings.smtp.port' })).not.toBeDisabled(),
        );
        confirm.mockRestore();
    });
});
