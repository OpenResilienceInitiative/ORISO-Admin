import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves for TypeScript and Vite
import { expect, screen, waitFor } from 'storybook/test';
import { useTranslation } from 'react-i18next';
import { M3Button } from '../../M3Button';
import { TourPreviewDialog } from './TourPreviewDialog';
import { tourPreviewKeys } from './tourPreviews';

type PracticeId = 'tenant-admin-create-practice' | 'tenant-admin-invite-practice';
const PreviewExercise = ({ id }: { id: PracticeId }) => {
    const [open, setOpen] = useState(false);
    const { t } = useTranslation();
    return (
        <>
            <M3Button variant="tonal" onClick={() => setOpen(true)}>
                {t(tourPreviewKeys(id).buttonKey)}
            </M3Button>
            <TourPreviewDialog id={id} open={open} onClose={() => setOpen(false)} />
        </>
    );
};

const meta = {
    component: PreviewExercise,
    args: { id: 'tenant-admin-create-practice' },
    globals: { locale: 'de' },
} satisfies Meta<typeof PreviewExercise>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DirectCreationForm: Story = {
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Anlegen üben' }));
        await waitFor(() => expect(screen.getByRole('dialog')).toBeVisible());
        await expect(screen.getByRole('button', { name: 'Vorschau' })).toBeDisabled();
        await expect(screen.getByRole('textbox', { name: /Vorname/ })).toHaveValue('');
    },
};

export const DirectCreation: Story = {
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Anlegen üben' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Beispieldaten einsetzen' }));
        await userEvent.click(screen.getByRole('button', { name: 'Vorschau' }));
        await userEvent.click(screen.getByRole('button', { name: 'Zurück' }));
        const firstname = screen.getByRole('textbox', { name: /Vorname/ });
        await expect(firstname).toHaveFocus();
        await userEvent.clear(firstname);
        await userEvent.type(firstname, 'Kim');
        await userEvent.click(screen.getByRole('button', { name: 'Vorschau' }));
        await expect(screen.getByTestId('tenant-admin-practice-preview')).toHaveTextContent('Kim Beispiel');
        await userEvent.click(screen.getByRole('button', { name: 'Konto probeweise anlegen' }));
        await expect(screen.getByTestId('tenant-admin-practice-result')).toHaveTextContent('Kim Beispiel');
    },
};

export const InvitationPreview: Story = {
    args: { id: 'tenant-admin-invite-practice' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Einladen üben' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Beispieldaten einsetzen' }));
        await userEvent.click(screen.getByRole('button', { name: 'Vorschau' }));
        await expect(screen.getByTestId('tenant-admin-practice-preview')).toHaveTextContent('Hallo Alex Beispiel');
    },
};

export const Invitation: Story = {
    args: { id: 'tenant-admin-invite-practice' },
    play: async (context) => {
        await InvitationPreview.play?.(context);
        await context.userEvent.click(screen.getByRole('button', { name: 'Versand simulieren' }));
        await expect(screen.getByTestId('tenant-admin-practice-result')).toHaveTextContent('Wartet auf Registrierung');
    },
};

export const SkipAndClose: Story = {
    args: { id: 'tenant-admin-invite-practice' },
    play: async ({ canvas, userEvent }) => {
        const open = canvas.getByRole('button', { name: 'Einladen üben' });
        await userEvent.click(open);
        await userEvent.click(await screen.findByRole('button', { name: 'Beispieldaten einsetzen' }));
        await userEvent.click(screen.getByRole('button', { name: 'Übung überspringen' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await waitFor(() => expect(open).toHaveFocus());
        await userEvent.click(open);
        await expect(await screen.findByRole('textbox', { name: /E-Mail/ })).toHaveValue('');
        await userEvent.click(screen.getByRole('button', { name: 'Schließen' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    },
};
