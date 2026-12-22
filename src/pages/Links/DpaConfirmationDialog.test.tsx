import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DpaConfirmationDialog, type HeldDpaConfirmation } from './DpaConfirmationDialog';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : key) }),
}));

const HELD: HeldDpaConfirmation = {
    id: 5,
    tenantId: 21,
    state: 'HELD_ADDRESS_CHANGED',
    recipientEmail: 'old@example.org',
    sentAt: null,
};
const send = vi.fn();
const onSent = vi.fn();
const onFailed = vi.fn();
const open = (state: HeldDpaConfirmation['state'] = 'HELD_ADDRESS_CHANGED') =>
    render(
        <DpaConfirmationDialog
            confirmation={{ ...HELD, state }}
            send={send}
            onSent={onSent}
            onFailed={onFailed}
            onClose={vi.fn()}
        />,
    );
const field = () => screen.getByRole('textbox');
const confirm = (name: 'sendAgain' | 'sendToNew') =>
    screen.getByRole('button', { name: `links.dpaConfirmation.dialog.${name}` });

describe('DpaConfirmationDialog (ORISO-Admin#1624)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        send.mockResolvedValue({ ...HELD, state: 'SENT' });
    });

    it('sends to the recorded address when it is left unchanged', async () => {
        open('HELD_DELIVERY_UNCLEAR');
        expect(screen.getByText(/doppelt/)).toBeTruthy();
        await userEvent.click(confirm('sendAgain'));
        expect(send).toHaveBeenCalledWith(5, undefined);
        await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
    });

    it('sends to a corrected address', async () => {
        open();
        await userEvent.clear(field());
        await userEvent.type(field(), ' new@example.org ');
        await userEvent.click(confirm('sendToNew'));
        expect(send).toHaveBeenCalledWith(5, 'new@example.org');
    });

    it('does not send to an invalid address', async () => {
        open();
        await userEvent.clear(field());
        await userEvent.type(field(), 'nobody');
        expect(confirm('sendToNew')).toHaveProperty('disabled', true);
        expect(screen.getByText('tenantOnboarding.validation.email')).toBeTruthy();
    });

    it.each([
        [400, /ungültig/],
        [409, /inzwischen erledigt/],
        [502, /bleibt zurückgehalten/],
    ])('explains a %i, stays open and asks for the current state', async (status, text) => {
        send.mockRejectedValue(new Response(null, { status }));
        open();
        await userEvent.click(confirm('sendAgain'));
        await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(text));
        expect(onSent).not.toHaveBeenCalled();
        expect(onFailed).toHaveBeenCalledTimes(1);
    });

    it('drops the send error once the address is edited', async () => {
        send.mockRejectedValue(new Response(null, { status: 400 }));
        open();
        await userEvent.click(confirm('sendAgain'));
        await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/ungültig/));
        await userEvent.type(field(), 'x');
        expect(screen.getByRole('alert').textContent).toBe('');
    });

    it('offers to only inform the Träger from the own mail program', () => {
        open();
        const href = screen.getByRole('link').getAttribute('href') ?? '';
        expect(href).toMatch(/^mailto:old@example\.org\?subject=/);
        expect(decodeURIComponent(href)).toContain('Vertragsunterlagen');
        expect(send).not.toHaveBeenCalled();
    });
});
