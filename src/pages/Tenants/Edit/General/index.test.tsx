import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { GeneralTenantSettings } from './index';
import { deleteTenantData } from '../../../../api/tenant/deleteTenantData';
import { snackbar } from '../../../../components/Snackbar';

type MutationOptions = { onSuccess: (data: unknown, variables: unknown) => void; onError: (error: Error) => void };

const mocks = vi.hoisted(() => ({
    navigate: vi.fn(),
    createTenant: vi.fn(),
    createTenantAdmin: vi.fn(),
    tenantOptions: undefined as MutationOptions | undefined,
    settings: { multitenancyWithSingleDomainEnabled: true },
}));

// The subdomain switch is read through this mock, so each test states the mode it covers instead of
// depending on the value shipped in src/config/subdomainFeature.ts.
const subdomainFeature = vi.hoisted(() => ({ finished: false }));
vi.mock('../../../../config/subdomainFeature', () => ({
    get SUBDOMAINS_TECHNICALLY_FINISHED() {
        return subdomainFeature.finished;
    },
}));

vi.mock('react-router-dom', () => ({
    useNavigate: () => mocks.navigate,
    useParams: () => ({ id: 'add' }),
}));
vi.mock('../../../../context/useAppConfig', () => ({
    useAppConfigContext: () => ({ settings: mocks.settings }),
}));
vi.mock('../../../../hooks/useSingleTenantData', () => ({
    useSingleTenantData: () => ({ data: undefined, isLoading: false }),
}));
vi.mock('../../../../hooks/useAddOrUpdateTenant.hook', () => ({
    useAddOrUpdateTenant: (options: MutationOptions) => {
        mocks.tenantOptions = options;
        return { mutate: mocks.createTenant };
    },
}));
vi.mock('../../../../hooks/useAddOrUpdateTenantAdmin.hook', () => ({
    useAddOrUpdateTenantAdmin: () => ({ mutate: mocks.createTenantAdmin }),
}));
vi.mock('../../../../api/tenant/deleteTenantData', () => ({ deleteTenantData: vi.fn().mockResolvedValue(undefined) }));

const fillCreateForm = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText(/tenants\.add\.form\.name\.placeholder/), 'Caritas Test');
    await user.type(screen.getByLabelText(/tenants\.add\.form\.allowedConsultantsLicense\.placeholder/), '5');
    await user.type(screen.getByLabelText(/tenantAdmins\.form\.username/), 'traeger-admin');
    await user.type(screen.getByLabelText(/tenantAdmins\.form\.password/), 'SecurePassword1!x');
    await user.type(screen.getByLabelText(/^email/), 'admin@example.org');
    await user.type(screen.getByLabelText(/^firstname/), 'Ada');
    await user.type(screen.getByLabelText(/^lastname/), 'Admin');
};

describe('Neuen Träger anlegen — Save (Admin#1206)', () => {
    beforeEach(() => {
        mocks.createTenant.mockReset();
        mocks.createTenantAdmin.mockReset();
        mocks.navigate.mockReset();
        mocks.settings = { multitenancyWithSingleDomainEnabled: true };
        subdomainFeature.finished = false;
    });

    it('has no subdomain field, also on a multi-domain installation (subdomains are not finished)', () => {
        mocks.settings = { multitenancyWithSingleDomainEnabled: false };

        render(<GeneralTenantSettings />);

        expect(screen.getByLabelText(/tenants\.add\.form\.name\.placeholder/)).toBeInTheDocument();
        expect(screen.queryByLabelText(/tenants\.add\.form\.subdomain\.placeholder/)).not.toBeInTheDocument();
    });

    it('asks for the subdomain on a multi-domain installation once subdomains are technically finished', () => {
        subdomainFeature.finished = true;
        mocks.settings = { multitenancyWithSingleDomainEnabled: false };

        render(<GeneralTenantSettings />);

        expect(screen.getByLabelText(/tenants\.add\.form\.subdomain\.placeholder/)).toBeInTheDocument();
    });

    it('sends one create request for a double click and shows Save as busy while it runs', async () => {
        const user = userEvent.setup();
        render(<GeneralTenantSettings />);
        await fillCreateForm(user);

        await user.dblClick(screen.getByRole('button', { name: 'card.edit.save' }));

        await waitFor(() => expect(mocks.createTenant).toHaveBeenCalledTimes(1));
        const save = screen.getByRole('button', { name: 'card.edit.save' });
        expect(save).toBeDisabled();
        expect(save).toHaveAttribute('aria-busy', 'true');
        await user.click(save);
        expect(mocks.createTenant).toHaveBeenCalledTimes(1);
    });

    it('keeps Save busy until the first Träger admin is created, too', async () => {
        const user = userEvent.setup();
        render(<GeneralTenantSettings />);
        await fillCreateForm(user);
        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(mocks.createTenant).toHaveBeenCalledTimes(1));

        // The tenant POST answered; the admin POST is still running.
        mocks.tenantOptions?.onSuccess({ id: 21 }, mocks.createTenant.mock.calls[0][0]);

        expect(mocks.createTenantAdmin).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('button', { name: 'card.edit.save' })).toBeDisabled();
    });

    it('enables Save again after a failed create so the user can correct and retry', async () => {
        const user = userEvent.setup();
        render(<GeneralTenantSettings />);
        await fillCreateForm(user);
        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(mocks.createTenant).toHaveBeenCalledTimes(1));

        mocks.tenantOptions?.onError(new Error('boom'));

        await waitFor(() => expect(screen.getByRole('button', { name: 'card.edit.save' })).toBeEnabled());
        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(mocks.createTenant).toHaveBeenCalledTimes(2));
    });
});

describe('Neuen Träger anlegen — the first admin is refused (Admin#1482)', () => {
    beforeEach(() => {
        vi.mocked(deleteTenantData).mockClear();
        mocks.createTenant.mockReset();
        mocks.createTenantAdmin.mockReset();
        mocks.navigate.mockReset();
        mocks.settings = { multitenancyWithSingleDomainEnabled: true };
        subdomainFeature.finished = false;
    });

    it.each([
        ['USERNAME_NOT_AVAILABLE', /tenantAdmins\.form\.username/],
        ['EMAIL_NOT_AVAILABLE', /^email/],
        ['PASSWORD_NOT_VALID', /tenantAdmins\.form\.password/],
    ])('shows %s on its field and keeps the form', async (reason, label) => {
        const user = userEvent.setup();
        render(<GeneralTenantSettings />);
        await fillCreateForm(user);
        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(mocks.createTenant).toHaveBeenCalledTimes(1));
        mocks.createTenantAdmin.mockImplementation((_payload, options) =>
            options.onError(new Response(null, { status: 409, headers: { 'X-Reason': reason } })),
        );

        mocks.tenantOptions?.onSuccess({ id: 21 }, mocks.createTenant.mock.calls[0][0]);

        await waitFor(() => expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true'));
        expect(screen.getByText(`message.error.${reason}`)).toBeInTheDocument();
        expect(screen.getByLabelText(/^firstname/)).toHaveValue('Ada');
        expect(mocks.navigate).not.toHaveBeenCalled();
        expect(deleteTenantData).toHaveBeenCalledTimes(1);
        expect(deleteTenantData).toHaveBeenCalledWith(21);
        expect(screen.getByRole('button', { name: 'card.edit.save' })).toBeEnabled();
    });
});

describe('Neuen Träger anlegen — the admin request fails on the server', () => {
    it('says that the Träger was not created and can be saved again', async () => {
        mocks.createTenant.mockReset();
        mocks.createTenantAdmin.mockReset();
        vi.mocked(deleteTenantData).mockClear();
        mocks.createTenantAdmin.mockImplementation((_payload, options) =>
            options.onError(new Response(null, { status: 500 })),
        );
        const toast = vi.spyOn(snackbar, 'error');
        const user = userEvent.setup();
        render(<GeneralTenantSettings />);
        await fillCreateForm(user);
        await user.click(screen.getByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(mocks.createTenant).toHaveBeenCalledTimes(1));

        mocks.tenantOptions?.onSuccess({ id: 21 }, mocks.createTenant.mock.calls[0][0]);

        await waitFor(() => expect(toast).toHaveBeenCalledWith({ message: 'tenants.message.adminFailedNotCreated' }));
        expect(deleteTenantData).toHaveBeenCalledTimes(1);
        expect(deleteTenantData).toHaveBeenCalledWith(21);
        expect(screen.getByRole('button', { name: 'card.edit.save' })).toBeEnabled();
        expect(mocks.navigate).not.toHaveBeenCalled();
        toast.mockRestore();
    });
});
