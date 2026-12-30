import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- Storybook 10 subpath export.
import { expect, fn } from 'storybook/test';
import { ThemeProvider } from '@mui/material/styles';
import { orisoMuiTheme } from '../../../theme/orisoMuiTheme';
import { CardGrid } from '../../CardGrid';
import { walkThroughTileHelp } from '../../TileHelp/tileHelpStory.matrix';
import { CallKeyRotationSettingsCard } from '.';

/** ORISO-Frontend#3128: when calls change their encryption keys. Platform admin only. */
const meta = {
    title: 'Settings/Einstellungen/Globale Konfigurationen/CallKeyRotationSettingsCard',
    component: CallKeyRotationSettingsCard,
    decorators: [
        (Story, { parameters }) => (
            <ThemeProvider theme={orisoMuiTheme}>
                <div style={{ maxWidth: parameters.tileWidth ?? 400 }}>
                    <Story />
                </div>
            </ThemeProvider>
        ),
    ],
    args: { isLoading: false, onSave: fn() },
} satisfies Meta<typeof CallKeyRotationSettingsCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('radio', { name: /nur beim Austritt/i })).toBeChecked();
    },
};

export const Editing: Story = {
    play: async ({ canvas, userEvent, args }) => {
        await userEvent.click(canvas.getByRole('button', { name: /edit|bearbeiten/i }));
        await userEvent.click(canvas.getByRole('radio', { name: /bei Eintritt und Austritt/i }));
        await userEvent.click(canvas.getByRole('button', { name: /speichern|save/i }));
        await expect(args.onSave).toHaveBeenCalledWith(
            { callKeyRotation: 'JOIN_AND_LEAVE', callKeyRotationJoinLimit: 10 },
            expect.anything(),
        );
    },
};

export const DisabledForNonSuperadmins: Story = {
    args: { disabled: true },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('radio', { name: /nur beim Austritt/i })).toBeDisabled();
        await expect(canvas.queryByRole('button', { name: /edit|bearbeiten/i })).toBeNull();
    },
};

export const InTheRaster: Story = {
    parameters: { tileWidth: 'none' },
    render: (args) => (
        <CardGrid raster>
            <CardGrid.Item>
                <CallKeyRotationSettingsCard {...args} />
            </CardGrid.Item>
            <CardGrid.Item>
                <div style={{ height: 720 }} />
            </CardGrid.Item>
        </CardGrid>
    ),
};

export const HelpSlideshow: Story = {
    ...InTheRaster,
    play: async ({ canvasElement }) => walkThroughTileHelp(canvasElement, 6),
};
