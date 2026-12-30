import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, waitFor, within } from 'storybook/test';
import i18n from '../../i18n';
import { CentreLegalTextsDialog } from '.';

/** Shown when an admin switches a counselling centre active whose legal texts are not published. */
const meta = {
    component: CentreLegalTextsDialog,
    args: { open: true, onOpenLegalTexts: fn(), onClose: fn() },
    beforeEach: async () => {
        await i18n.changeLanguage('de');
    },
} satisfies Meta<typeof CentreLegalTextsDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SomeTextsMissing: Story = {
    args: { missingLegalTexts: ['PRIVACY', 'IMPRINT'] },
    play: async ({ args, userEvent }) => {
        const dialog = within(await screen.findByRole('dialog'));
        await waitFor(() => expect(dialog.getByText('Es fehlen: Datenschutzerklärung, Impressum.')).toBeVisible());
        await userEvent.click(dialog.getByRole('button', { name: 'Rechtstexte öffnen' }));
        await expect(args.onOpenLegalTexts).toHaveBeenCalledOnce();
        await expect(args.onClose).not.toHaveBeenCalled();
    },
};

/** Without the detail which text is missing, the dialog names all three. */
export const MissingTextsUnknown: Story = {
    play: async ({ args, userEvent }) => {
        const dialog = within(await screen.findByRole('dialog'));
        await expect(dialog.queryByText(/Es fehlen/)).toBeNull();
        await userEvent.click(dialog.getByText('Schließen'));
        await expect(args.onClose).toHaveBeenCalledOnce();
    },
};
