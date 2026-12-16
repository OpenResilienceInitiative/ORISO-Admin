import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves for TypeScript and Vite
import { expect, screen, waitFor, within } from 'storybook/test';
import { M3Button } from '../../M3Button';
import { TourPreviewDialog } from './TourPreviewDialog';

const PracticeExample = () => {
    const [open, setOpen] = useState(false);
    return (
        <>
            <M3Button variant="tonal" onClick={() => setOpen(true)}>
                Frage bearbeiten üben
            </M3Button>
            <TourPreviewDialog id="journey-practice" open={open} onClose={() => setOpen(false)} />
        </>
    );
};

const meta = {
    component: PracticeExample,
    title: 'Rundgänge/Registrierungsreisen',
    id: 'admin-journey-practice',
    globals: { locale: 'de' },
} satisfies Meta<typeof PracticeExample>;

export default meta;
type Story = StoryObj<typeof meta>;

const begin: NonNullable<Story['play']> = async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Frage bearbeiten üben' }));
    await screen.findByRole('dialog', { name: /Mailberatung bei Geldsorgen/ });
};

export const ChooseQuestion: Story = {
    play: begin,
};

const edit: NonNullable<Story['play']> = async (context) => {
    await begin(context);
    const { userEvent } = context;
    await userEvent.click(screen.getByRole('button', { name: 'Erste Unterstützung' }));
    const question = await screen.findByRole('textbox', { name: 'Frage' });
    await userEvent.clear(question);
    await userEvent.type(question, 'Was möchten Sie zuerst klären?');
};

export const EditQuestion: Story = {
    play: edit,
};

export const AskerPreview: Story = {
    play: async (context) => {
        await edit(context);
        const { userEvent } = context;
        await userEvent.click(screen.getByRole('button', { name: 'Vorschau öffnen' }));
        const group = await screen.findByRole('group', { name: 'Was möchten Sie zuerst klären?' });
        const answer = within(group).getByRole('radio', { name: 'Briefe und Rechnungen sortieren' });
        await userEvent.click(answer);
        await expect(answer).toBeChecked();
    },
};

export const BackAndSkip: Story = {
    play: async ({ canvas, userEvent, ...context }) => {
        await AskerPreview.play?.({ canvas, userEvent, ...context });
        const trigger = canvas.getByRole('button', { name: 'Frage bearbeiten üben' });
        await userEvent.click(screen.getByRole('button', { name: 'Zurück' }));
        await expect(screen.getByRole('textbox', { name: 'Frage' })).toHaveValue('Was möchten Sie zuerst klären?');
        await userEvent.click(screen.getByRole('button', { name: 'Übung überspringen' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        await waitFor(() => expect(trigger).toHaveFocus());
        await userEvent.click(trigger);
        await userEvent.click(await screen.findByRole('button', { name: 'Erste Unterstützung' }));
        await expect(screen.getByRole('textbox', { name: 'Frage' })).toHaveValue(
            'Wobei wünschen Sie zuerst Unterstützung?',
        );
    },
};
