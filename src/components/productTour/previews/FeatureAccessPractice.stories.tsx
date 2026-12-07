import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves for TypeScript and Vite
import { expect, screen, waitFor, within } from 'storybook/test';
import { M3Button } from '../../M3Button';
import { TourPreviewDialog } from './TourPreviewDialog';
import { tourPreviewKeys } from './tourPreviews';

const Preview = ({ mode }: { mode: 'mail' | 'live' }) => {
    const [open, setOpen] = useState(true);
    const { t } = useTranslation();
    const id = mode === 'mail' ? 'feature-access-mail-practice' : 'feature-access-live-chat-practice';
    return (
        <main style={{ padding: 24 }}>
            <M3Button variant="tonal" onClick={() => setOpen(true)}>
                {t(tourPreviewKeys(id).buttonKey)}
            </M3Button>
            <TourPreviewDialog id={id} open={open} onClose={() => setOpen(false)} />
        </main>
    );
};

const meta = {
    component: Preview,
    args: { mode: 'mail' },
    parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Preview>;

export default meta;
type Story = StoryObj<typeof meta>;

const demoStatus = () => within(screen.getByRole('dialog')).getByRole('status');

export const MailCentreChoice: Story = {
    play: async ({ userEvent }) => {
        const centre = within(await screen.findByRole('group', { name: /Beratungsstelle|Counselling centre/ }));
        const value = centre.getByRole('button', { name: /Video(anrufe| calls): (Aktiviert|Activated)/i });
        await waitFor(() => expect(value).toBeVisible());
        await userEvent.click(value);
        await expect(
            centre.getByRole('button', { name: /Video(anrufe| calls): (Deaktiviert|Deactivated)/i }),
        ).toBeEnabled();
        await expect(demoStatus()).toHaveTextContent(
            /Videoanrufe stehen in dieser Mailberatung nicht zur Verfügung|Video calls are unavailable/,
        );
    },
};

export const MailRequirement: Story = {
    play: async ({ userEvent }) => {
        const platform = within(await screen.findByRole('group', { name: /^(Plattform|Platform)$/ }));
        const value = platform.getByRole('button', { name: /Video(anrufe| calls): (Aktiviert|Activated)/i });
        await waitFor(() => expect(value).toBeVisible());
        await userEvent.click(value);
        await userEvent.click(platform.getByRole('button', { name: /Als Vorgabe festlegen|Make it a requirement/ }));
        const centre = within(screen.getByRole('group', { name: /Beratungsstelle|Counselling centre/ }));
        await expect(
            centre.getByRole('button', { name: /Video(anrufe| calls): (Deaktiviert|Deactivated)/i }),
        ).toBeDisabled();
        await expect(demoStatus()).toHaveTextContent(
            /Videoanrufe stehen in dieser Mailberatung nicht zur Verfügung|Video calls are unavailable/,
        );
    },
};

const startChat = async (userEvent: Parameters<NonNullable<Story['play']>>[0]['userEvent']) => {
    const start = await screen.findByRole('button', { name: /Beispielchat starten|Start sample chat/ });
    await expect(start).toBeDisabled();
    const activate = screen.getByRole('button', { name: /Beispiellink aktivieren|Activate sample link/ });
    await waitFor(() => expect(activate).toBeVisible());
    await userEvent.click(activate);
    await userEvent.click(start);
    await expect(demoStatus()).toHaveTextContent(/Beispielgespräch läuft|The sample chat is running/);
};

export const LiveChatInProgress: Story = {
    args: { mode: 'live' },
    play: async ({ userEvent }) => startChat(userEvent),
};

export const LiveChatEnded: Story = {
    args: { mode: 'live' },
    play: async ({ userEvent }) => {
        await startChat(userEvent);
        await userEvent.click(screen.getByRole('button', { name: /Beispielchat beenden|End sample chat/ }));
        await expect(demoStatus()).toHaveTextContent(/Beispielgespräch ist beendet|The sample chat has ended/);
    },
};
