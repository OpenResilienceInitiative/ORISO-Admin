import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { TourPreviewBody } from './TourPreviewBody';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const key = (name: string) => `productTour.preview.featureAccess.${name}`;
const controls = (level: string) => within(screen.getByRole('group', { name: key(level) }));
const valueButton = (level: string) =>
    controls(level).getByRole('button', { name: /permissions.policy.(de)?activated/ });
const requirementButton = (level: string) =>
    controls(level).getByRole('button', { name: /policy.(makeAdjustable|makeRequired)/ });
const action = (name: string) => screen.getByRole('button', { name: key(name) });

it('applies the platform requirement before tenant and agency choices and restores own values on unlock', async () => {
    const user = userEvent.setup();
    render(<TourPreviewBody id="feature-access-mail-practice" />);
    expect(screen.getByRole('status')).toHaveTextContent(key('videoOn'));
    expect(screen.getByText(key('mailHistory'))).toBeVisible();
    await user.click(valueButton('agency'));
    expect(screen.getByRole('status')).toHaveTextContent(key('videoOff'));
    expect(valueButton('tenant')).toHaveAttribute('aria-pressed', 'true');

    await user.click(requirementButton('tenant'));
    expect(valueButton('agency')).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(key('videoOn'));
    await user.click(valueButton('platform'));
    await user.click(requirementButton('platform'));
    expect(valueButton('tenant')).toBeDisabled();
    expect(valueButton('agency')).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(key('videoOff'));
    await user.click(requirementButton('platform'));
    expect(valueButton('tenant')).toBeEnabled();
    expect(valueButton('agency')).toBeDisabled();
    await user.click(requirementButton('tenant'));
    expect(valueButton('agency')).toBeEnabled();
    expect(valueButton('agency')).toHaveAttribute('aria-pressed', 'false');
});

it('enables a sample link, starts and ends a one-off chat without making requests', async () => {
    const user = userEvent.setup();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const close = vi.fn();
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open');
    const storage = vi.spyOn(Storage.prototype, 'setItem');
    try {
        render(<TourPreviewBody id="feature-access-live-chat-practice" onSkip={close} />);
        expect(action('startChat')).toBeDisabled();
        await user.click(action('activateLink'));
        await user.click(action('startChat'));
        expect(screen.getByRole('status')).toHaveTextContent(key('chatRunning'));
        await user.click(action('endChat'));
        expect(screen.getByRole('status')).toHaveTextContent(key('chatEnded'));
        expect(screen.queryByText(key('mailHistory'))).not.toBeInTheDocument();
        await user.click(action('skip'));
        expect(close).toHaveBeenCalledOnce();
        expect(fetch).not.toHaveBeenCalled();
        expect(xhr).not.toHaveBeenCalled();
        expect(storage).not.toHaveBeenCalled();
    } finally {
        xhr.mockRestore();
        storage.mockRestore();
    }
});
