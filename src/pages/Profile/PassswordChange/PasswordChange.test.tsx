import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { snackbar } from '../../../components/Snackbar';
import { PasswordChange } from './index';
import { PasswordChangeCounsellorNotice } from './PasswordChangeCounsellorNotice';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

const mocks = vi.hoisted(() => ({
    isCounsellor: false,
    onSuccess: undefined as undefined | (() => void),
    success: vi.fn(),
    failure: undefined as unknown,
}));

vi.mock('../../../hooks/useUserRoles.hook', () => ({
    useUserRoles: () => ({ isCounsellor: mocks.isCounsellor }),
}));

vi.mock('../../../hooks/useUpdateUserPassword.hook', () => ({
    useUpdateUserPassword: (options: { onSuccess: () => void }) => {
        mocks.onSuccess = options.onSuccess;
        return {
            mutate: (_data: unknown, callbacks?: { onError: (error: unknown) => void }) => {
                (options as { onError?: (error: unknown) => void }).onError?.(mocks.failure);
                callbacks?.onError(mocks.failure);
            },
        };
    },
}));

const openForm = async () => {
    render(<PasswordChange />);
    await userEvent.click(screen.getByText('profile.passwordChange.editButton'));
};

describe('PasswordChange counsellor notice', () => {
    beforeEach(() => {
        vi.spyOn(snackbar, 'success').mockImplementation(mocks.success as never);
        vi.spyOn(snackbar, 'error').mockImplementation(vi.fn() as never);
        mocks.isCounsellor = false;
        mocks.success.mockReset();
    });

    it('shows the notice above the form for accounts that also counsel', async () => {
        mocks.isCounsellor = true;
        await openForm();
        expect(screen.getByText('profile.passwordChange.counsellorNotice')).toBeInTheDocument();
        expect(document.getElementById('oldPassword')).toBeInTheDocument();
    });

    it('shows no notice for admins without the consultant role', async () => {
        await openForm();
        expect(screen.queryByText('profile.passwordChange.counsellorNotice')).not.toBeInTheDocument();
        expect(document.getElementById('oldPassword')).toBeInTheDocument();
    });

    it('adds the recovery line to the success message for counsellors only', () => {
        mocks.isCounsellor = true;
        const { unmount } = render(<PasswordChange />);
        mocks.onSuccess?.();
        expect(mocks.success).toHaveBeenCalledWith({
            message: 'profile.passwordChange.success',
            description: 'profile.passwordChange.success.counsellor',
        });
        unmount();

        mocks.isCounsellor = false;
        render(<PasswordChange />);
        mocks.onSuccess?.();
        expect(mocks.success).toHaveBeenLastCalledWith({
            message: 'profile.passwordChange.success',
            description: undefined,
        });
    });
});

describe('PasswordChangeCounsellorNotice', () => {
    it('links to the counselling app when its URL is known', () => {
        render(<PasswordChangeCounsellorNotice counsellingAppUrl="https://app.example.org" />);
        expect(screen.getByRole('link', { name: 'profile.passwordChange.counsellorNotice.link' })).toHaveAttribute(
            'href',
            'https://app.example.org',
        );
    });

    it('shows text only without an app URL', () => {
        render(<PasswordChangeCounsellorNotice counsellingAppUrl={null} />);
        expect(screen.getByText('profile.passwordChange.counsellorNotice')).toBeInTheDocument();
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });
});

describe('PasswordChange failure causes', () => {
    const save = async (failure: unknown) => {
        mocks.failure = failure;
        await openForm();
        const user = userEvent.setup();
        await user.type(document.getElementById('oldPassword')!, 'OldSecurePassword1!');
        await user.type(document.getElementById('newPassword')!, 'NewSecurePassword1!');
        await user.type(document.getElementById('passwordConfirmation')!, 'NewSecurePassword1!');
        await user.click(screen.getByText('profile.passwordChange.save'));
    };

    it.each([
        [400, 'oldPassword', 'profile.passwordChange.error'],
        [409, 'newPassword', 'profile.passwordChange.error.sameAsCurrent'],
    ])('puts a %i on the %s field', async (status, field, message) => {
        const toast = vi.spyOn(snackbar, 'error').mockImplementation(vi.fn() as never);
        await save(new Response(null, { status }));
        await waitFor(() => expect(document.getElementById(field)).toHaveAttribute('aria-invalid', 'true'));
        expect(await screen.findByText(message)).toBeInTheDocument();
        expect(toast).not.toHaveBeenCalledWith({ message: 'profile.passwordChange.error' });
    });

    it('does not blame the current password for a server failure', async () => {
        const toast = vi.spyOn(snackbar, 'error').mockImplementation(vi.fn() as never);
        await save(new Response(null, { status: 500 }));
        await waitFor(() =>
            expect(toast).toHaveBeenCalledWith({ message: 'profile.passwordChange.error.unavailable' }),
        );
    });
});

describe('PasswordChange refusals use the shared feedback', () => {
    it.each([400, 409])('says on a %i that nothing was saved and focuses the field', async (status) => {
        const toast = vi.spyOn(snackbar, 'error').mockImplementation(vi.fn() as never);
        toast.mockClear();
        mocks.failure = new Response(null, { status });
        await openForm();
        const user = userEvent.setup();
        await user.type(document.getElementById('oldPassword')!, 'OldSecurePassword1!');
        await user.type(document.getElementById('newPassword')!, 'NewSecurePassword1!');
        await user.type(document.getElementById('passwordConfirmation')!, 'NewSecurePassword1!');
        await user.click(screen.getByText('profile.passwordChange.save'));

        const field = status === 400 ? 'oldPassword' : 'newPassword';
        await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
        expect(toast.mock.calls[0][0]).toMatchObject({ message: 'form.errors.notSaved' });
        await waitFor(() => expect(document.getElementById(field)).toHaveFocus());
    });
});
