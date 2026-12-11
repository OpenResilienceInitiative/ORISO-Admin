import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { TourPreviewDialog } from './TourPreviewDialog';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'de' } }),
}));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const artifact = 'productTour.preview.adminPractice';
const button = (key: string) => screen.getByRole('button', { name: `${artifact}.${key}` });

it('previews hand-entered data and keeps it editable before simulating account creation', async () => {
    const user = userEvent.setup();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    render(<TourPreviewDialog id="tenant-admin-create-practice" open onClose={vi.fn()} />);

    expect((button('review') as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText(/^productTour.preview.adminPractice.firstName/), 'Jana');
    await user.type(screen.getByLabelText(/^productTour.preview.adminPractice.lastName/), 'Beispiel');
    await user.type(screen.getByLabelText(/^productTour.preview.adminPractice.email/), 'jana@example.invalid');
    await user.click(button('review'));
    expect(screen.getByTestId('tenant-admin-practice-preview').textContent).toContain('jana@example.invalid');

    await user.click(button('back'));
    const email = screen.getByLabelText<HTMLInputElement>(/^productTour.preview.adminPractice.email/);
    expect(email.value).toBe('jana@example.invalid');
    await user.clear(email);
    await user.type(email, 'test@example.invalid');
    await user.click(button('review'));
    await user.click(button('create'));

    expect(screen.getByTestId('tenant-admin-practice-result').textContent).toContain('test@example.invalid');
    expect(fetch).not.toHaveBeenCalled();
});

it('previews an editable sample invitation and simulates its status without requests or storage', async () => {
    const user = userEvent.setup();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const writeStorage = vi.spyOn(Storage.prototype, 'setItem');
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open');
    try {
        render(<TourPreviewDialog id="tenant-admin-invite-practice" open onClose={vi.fn()} />);
        await user.click(button('fillExample'));
        const email = screen.getByLabelText<HTMLInputElement>(/^productTour.preview.adminPractice.email/);
        expect(email.value).toBe('alex.beispiel@example.invalid');
        await user.clear(email);
        await user.type(email, 'mistyped');
        expect((button('review') as HTMLButtonElement).disabled).toBe(true);
        await user.clear(email);
        await user.type(email, 'alex@example.invalid');
        await user.click(button('review'));

        const preview = screen.getByTestId('tenant-admin-practice-preview');
        expect(preview.textContent).toContain('alex@example.invalid');
        expect(preview.textContent).toContain(`${artifact}.mailPreview`);
        await user.click(button('invite'));
        expect(screen.getByTestId('tenant-admin-practice-result').textContent).toContain(`${artifact}.inviteStatus`);
        expect(fetch).not.toHaveBeenCalled();
        expect(xhr).not.toHaveBeenCalled();
        expect(writeStorage).not.toHaveBeenCalled();
    } finally {
        xhr.mockRestore();
        writeStorage.mockRestore();
    }
});

it('allows skipping without creating a result and reopens with a fresh draft', async () => {
    const user = userEvent.setup();
    const close = vi.fn();
    const { rerender } = render(<TourPreviewDialog id="tenant-admin-create-practice" open onClose={close} />);
    await user.click(button('fillExample'));
    await user.click(button('skip'));
    expect(close).toHaveBeenCalledOnce();
    expect(screen.queryByTestId('tenant-admin-practice-result')).toBeNull();

    rerender(<TourPreviewDialog id="tenant-admin-create-practice" open={false} onClose={close} />);
    rerender(<TourPreviewDialog id="tenant-admin-create-practice" open onClose={close} />);
    expect(screen.getByLabelText<HTMLInputElement>(/^productTour.preview.adminPractice.email/).value).toBe('');
});
