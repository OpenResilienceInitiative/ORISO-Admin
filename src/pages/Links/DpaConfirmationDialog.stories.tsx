import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- valid `storybook` package-exports subpath; the eslint resolver predates exports maps
import { expect, fn, screen, waitFor } from 'storybook/test';
import { DpaConfirmationDialog, type HeldDpaConfirmation } from './DpaConfirmationDialog';

const HELD: HeldDpaConfirmation = {
    id: 5,
    tenantId: 21,
    state: 'HELD_ADDRESS_CHANGED',
    recipientEmail: 'sabine.keller@caritas-passau.example.org',
    sentAt: null,
};

/**
 * Actions for a held confirmation of the contract documents: send again, send to another address,
 * or only inform the Träger from the own mail program.
 */
const meta = {
    title: 'Organisms/Pages/Links/DpaConfirmationDialog',
    component: DpaConfirmationDialog,
    args: {
        confirmation: HELD,
        send: fn(async () => ({ ...HELD, state: 'SENT' as const })),
        onSent: fn(),
        onFailed: fn(),
        onClose: fn(),
    },
} satisfies Meta<typeof DpaConfirmationDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const emailField = () => screen.findByRole('textbox', { name: /E-Mail-Adresse|E-mail address/ });

export const AddressChanged: Story = {
    play: async ({ args, userEvent }) => {
        const field = await emailField();
        await userEvent.clear(field);
        await userEvent.type(field, 'leitung@caritas-passau.example.org');
        await userEvent.click(screen.getByRole('button', { name: /An neue Adresse senden|Send to new address/ }));
        await expect(args.send).toHaveBeenCalledWith(5, 'leitung@caritas-passau.example.org');
        await waitFor(() => expect(args.onSent).toHaveBeenCalled());
    },
};

export const DeliveryUnclear: Story = {
    args: { confirmation: { ...HELD, state: 'HELD_DELIVERY_UNCLEAR' } },
    play: async ({ args, userEvent }) => {
        await emailField();
        await userEvent.click(screen.getByRole('button', { name: /Erneut senden|Send again/ }));
        await expect(args.send).toHaveBeenCalledWith(5, undefined);
    },
};

export const InvalidAddress: Story = {
    play: async ({ userEvent }) => {
        await userEvent.clear(await emailField());
        await expect(screen.getByRole('button', { name: /An neue Adresse senden|Send to new address/ })).toBeDisabled();
    },
};

export const SendFailed: Story = {
    args: { send: fn(async () => Promise.reject(new Response(null, { status: 502 }))) },
    play: async ({ args, userEvent }) => {
        await emailField();
        await userEvent.click(screen.getByRole('button', { name: /Erneut senden|Send again/ }));
        // By text: the app's empty toast region is an alert too.
        await expect(await screen.findByText(/nicht bestätigt|not confirmed/)).toHaveAttribute('role', 'alert');
        await expect(args.onSent).not.toHaveBeenCalled();
    },
};

/** Sending: the confirm button is busy and cannot be pressed twice. */
export const Sending: Story = {
    args: { send: fn(() => new Promise<never>(() => {})) },
    play: async ({ args, userEvent }) => {
        await emailField();
        const button = screen.getByRole('button', { name: /Erneut senden|Send again/ });
        await userEvent.click(button);
        await expect(button).toBeDisabled();
        await expect(args.send).toHaveBeenCalledTimes(1);
    },
};
