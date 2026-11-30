import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- Storybook 10 subpath export.
import { expect, fn, waitFor, within } from 'storybook/test';
import { ThemeProvider } from '@mui/material/styles';
import { orisoMuiTheme } from '../../theme/orisoMuiTheme';
import { CardGrid } from '../CardGrid';
import { SupportEmailSettingsCard } from './SupportEmailSettingsCard';
import { FurtherCounsellingPostcodeSettingsCard } from './FurtherCounsellingPostcodeSettingsCard';
import { ChatMessageSettingsCard } from './ChatMessageSettingsCard';
import { illegibleInk, inkHex } from '../../utils/storybook/legibleText';

/**
 * ORISO-Admin#1685 (Frank, Settings > Configuration in dark mode): the selected radio of "Forwarding:
 * postcode" stayed brand red #a5000a on the dark card (1.8:1), the switch ticks of "Chat messages" too
 * (2.1:1), and MUI's light-only helper texts were black on it (1.05:1). The cards as they sit in the
 * raster, measured as rendered for the default red, yellow and blue, light and dark.
 */
const Configuration = () => (
    <ThemeProvider theme={orisoMuiTheme}>
        <CardGrid raster>
            <CardGrid.Item>
                <SupportEmailSettingsCard value="" isLoading={false} onSave={fn()} />
            </CardGrid.Item>
            <CardGrid.Item>
                <FurtherCounsellingPostcodeSettingsCard mode="SMART" isLoading={false} onSave={fn()} />
            </CardGrid.Item>
            <CardGrid.Item>
                <ChatMessageSettingsCard
                    disabledFormats=""
                    maxWidth="770"
                    collapseThreshold="300"
                    isLoading={false}
                    onSave={fn()}
                />
            </CardGrid.Item>
        </CardGrid>
    </ThemeProvider>
);

const meta = {
    title: 'Settings/Einstellungen/Globale Konfigurationen/Contrast',
    component: Configuration,
    parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Configuration>;
export default meta;
type Story = StoryObj<typeof meta>;

const everyInkReads: Story['play'] = async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText(/Support-Adresse|Support address/);
    const radio = await waitFor(() => {
        const node = canvasElement.querySelector('.MuiRadio-root.Mui-checked');
        expect(node).toBeTruthy();
        return node as Element;
    });
    // The selected dot is the legible brand ink, never the raw light-scheme red on a dark card.
    await waitFor(() =>
        expect(inkHex(radio)).toBe(
            getComputedStyle(document.documentElement).getPropertyValue('--oriso-primary-text').trim().toLowerCase(),
        ),
    );
    // Colours ease in after the scheme is applied (transitions on color): measure once they settled.
    await waitFor(() => expect(illegibleInk(canvasElement)).toEqual([]), { timeout: 3000 });
};

const seeded = (seed: string | undefined, scheme: 'light' | 'dark'): Story => ({
    globals: { scheme },
    parameters: { ...meta.parameters, ...(seed ? { orisoSeed: seed } : {}) },
    play: everyInkReads,
});

export const DefaultDark = seeded(undefined, 'dark');
export const YellowDark = seeded('#f9a825', 'dark');
export const YellowLight = seeded('#f9a825', 'light');
export const BlueDark = seeded('#1565c0', 'dark');
