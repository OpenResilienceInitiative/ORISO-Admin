import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- Storybook 10 subpath export.
import { expect, fn, userEvent, within } from 'storybook/test';
import { ThemeProvider } from '@mui/material/styles';
import { orisoMuiTheme } from '../../../theme/orisoMuiTheme';
import { CardGrid } from '../../CardGrid';
import { walkThroughTileHelp } from '../../TileHelp/tileHelpStory.matrix';
import { LiveChatRetentionSettingsCard, TemporaryGuestAccountsSettingsCard, TemporaryMessagesSettingsCard } from '.';
import type { TemporaryAccountSettings } from '../../../types/TemporaryAccountSettings';

const defaults: TemporaryAccountSettings = {
    callDeleteAfterMinutes: 15,
    callMaxLifetimeHours: 24,
    chatInactivityDays: 30,
    hidePasswordField: false,
    messageRetention: 'GUEST_DECIDES',
    liveChatRetentionHours: 48,
    liveChatEndAfterHours: 6,
    revision: 0,
};

const meta = {
    title: 'Settings/Einstellungen/Globale Konfigurationen/TemporaryAccountSettingsCards',
    id: 'organisms-globalsettings-temporaryaccountsettingscards',
    component: TemporaryGuestAccountsSettingsCard,
    decorators: [
        (Story, { parameters }) => (
            <ThemeProvider theme={orisoMuiTheme}>
                <div style={{ maxWidth: parameters.tileWidth ?? 400 }}>
                    <Story />
                </div>
            </ThemeProvider>
        ),
    ],
    args: { data: defaults, isLoading: false, isSaving: false, onSave: fn() },
} satisfies Meta<typeof TemporaryGuestAccountsSettingsCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const GuestAccountsDefault: Story = {};
export const GuestAccountsLoading: Story = { args: { data: undefined, isLoading: true } };
export const GuestAccountsLoadError: Story = { args: { data: undefined, error: new Error('network') } };

export const GuestAccountsSave: Story = {
    play: async ({ canvasElement, args }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: /edit|bearbeiten/i }));
        const chatDays = canvas.getAllByRole('spinbutton')[2];
        await userEvent.clear(chatDays);
        await userEvent.type(chatDays, '7');
        await userEvent.click(canvas.getByRole('switch'));
        await userEvent.click(canvas.getByRole('button', { name: /save|speichern/i }));
        await expect(args.onSave).toHaveBeenCalledWith(
            { ...defaults, chatInactivityDays: 7, hidePasswordField: true },
            expect.anything(),
        );
    },
};

export const GuestAccountsValidationError: Story = {
    play: async ({ canvasElement, args }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: /edit|bearbeiten/i }));
        const maxHours = canvas.getAllByRole('spinbutton')[1];
        await userEvent.clear(maxHours);
        await userEvent.type(maxHours, '25');
        await userEvent.click(canvas.getByRole('button', { name: /save|speichern/i }));
        await expect(await canvas.findByText(/1.*24/)).toBeVisible();
        await expect(args.onSave).not.toHaveBeenCalled();
    },
};

export const MessagesDefault: Story = { render: (args) => <TemporaryMessagesSettingsCard {...args} /> };
export const MessagesLoadError: Story = {
    args: { data: undefined, error: new Error('network') },
    render: (args) => <TemporaryMessagesSettingsCard {...args} />,
};
export const MessagesSave: Story = {
    render: (args) => <TemporaryMessagesSettingsCard {...args} />,
    play: async ({ canvasElement, args }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: /edit|bearbeiten/i }));
        await userEvent.click(canvas.getAllByRole('radio')[0]);
        await userEvent.click(canvas.getByRole('button', { name: /save|speichern/i }));
        await expect(args.onSave).toHaveBeenCalledWith(
            { ...defaults, messageRetention: 'ALWAYS_TEMPORARY' },
            expect.anything(),
        );
    },
};

export const LiveChatRetentionDefault: Story = { render: (args) => <LiveChatRetentionSettingsCard {...args} /> };
export const LiveChatRetentionLoadError: Story = {
    args: { data: undefined, error: new Error('network') },
    render: (args) => <LiveChatRetentionSettingsCard {...args} />,
};
export const LiveChatRetentionSave: Story = {
    render: (args) => <LiveChatRetentionSettingsCard {...args} />,
    play: async ({ canvas, userEvent: user, args }) => {
        await user.click(canvas.getByRole('button', { name: /edit|bearbeiten/i }));
        const [end, hours] = canvas.getAllByRole('spinbutton');
        await user.clear(end);
        await user.type(end, '3');
        await user.clear(hours);
        await user.type(hours, '24');
        await user.click(canvas.getByRole('button', { name: /save|speichern/i }));
        await expect(args.onSave).toHaveBeenCalledWith(
            { ...defaults, liveChatEndAfterHours: 3, liveChatRetentionHours: 24 },
            expect.anything(),
        );
    },
};
export const LiveChatRetentionValidationError: Story = {
    render: (args) => <LiveChatRetentionSettingsCard {...args} />,
    play: async ({ canvas, userEvent: user, args }) => {
        await user.click(canvas.getByRole('button', { name: /edit|bearbeiten/i }));
        const [, hours] = canvas.getAllByRole('spinbutton');
        await user.clear(hours);
        await user.type(hours, '1');
        await user.click(canvas.getByRole('button', { name: /save|speichern/i }));
        await expect(await canvas.findByText(/2.*48/)).toBeVisible();
        await expect(args.onSave).not.toHaveBeenCalled();
    },
};

/** The tiles as they sit on the page: the wide one with its panels, the short one with its picture. */
export const InTheRaster: Story = {
    parameters: { tileWidth: 'none' },
    render: (args) => (
        <CardGrid raster>
            <CardGrid.Item span={2}>
                <TemporaryGuestAccountsSettingsCard {...args} />
            </CardGrid.Item>
            <CardGrid.Item>
                <TemporaryMessagesSettingsCard {...args} />
            </CardGrid.Item>
            <CardGrid.Item>
                <LiveChatRetentionSettingsCard {...args} />
            </CardGrid.Item>
        </CardGrid>
    ),
};

/** The explanation behind the info button of the guest accounts tile. */
export const GuestAccountsHelpSlideshow: Story = {
    render: (args) => <TemporaryGuestAccountsSettingsCard {...args} />,
    play: async ({ canvasElement }) => walkThroughTileHelp(canvasElement, 4),
};

/** The explanation behind the info button of the messages tile. */
export const MessagesHelpSlideshow: Story = {
    render: (args) => <TemporaryMessagesSettingsCard {...args} />,
    play: async ({ canvasElement }) => walkThroughTileHelp(canvasElement, 3),
};
