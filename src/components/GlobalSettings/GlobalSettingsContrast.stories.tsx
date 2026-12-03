import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- Storybook 10 subpath export.
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { ThemeProvider } from '@mui/material/styles';
import { orisoMuiTheme } from '../../theme/orisoMuiTheme';
import { CardGrid } from '../CardGrid';
import { SupportEmailSettingsCard } from './SupportEmailSettingsCard';
import { FurtherCounsellingPostcodeSettingsCard } from './FurtherCounsellingPostcodeSettingsCard';
import { ChatMessageSettingsCard } from './ChatMessageSettingsCard';
import { fillContrast, illegibleInk, inkHex } from '../../utils/storybook/legibleText';

/**
 * ORISO-Admin#1685 (Frank, Settings > Configuration in dark mode): the selected radio of "Forwarding:
 * postcode" stayed brand red #a5000a on the dark card (1.8:1), the switch ticks of "Chat messages" too
 * (2.1:1), and MUI's light-only helper texts were black on it (1.05:1). The cards as they sit in the
 * raster, measured as rendered for the default red, yellow and blue, light and dark.
 *
 * Round 3 (Frank): an active control must LOOK active. The selected radio and the switch track take
 * --admin-control-active: the brand fill in light, the brand's light accent (tone 80, a light pink-red,
 * a light yellow) in dark, never the pale near-grey primary, >= 3:1 against the card.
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
    const active = () =>
        // Light without a brand runs on the static stylesheet (no engine tokens): the default red.
        getComputedStyle(document.documentElement).getPropertyValue('--admin-control-active').trim().toLowerCase() ||
        '#a5000a';
    // The selected dot is the active-control colour, never the raw light-scheme red on a dark card.
    await waitFor(() => expect(inkHex(radio)).toBe(active()));
    // ...and it is a colour, not a pale grey that reads as "off": its channels spread like a hue does.
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(inkHex(radio).slice(at, at + 2), 16));
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeGreaterThanOrEqual(40);
    // A switch that is on: its track is the same colour and stands out from the card (WCAG 1.4.11).
    const track = canvasElement.querySelector('.Mui-checked + .MuiSwitch-track');
    if (track) {
        await waitFor(() => expect(fillContrast(track)).toBeGreaterThanOrEqual(3));
    }
    // Colours ease in after the scheme is applied (transitions on color): measure once they settled.
    await waitFor(() => expect(illegibleInk(canvasElement)).toEqual([]), { timeout: 3000 });
};

const seeded = (seed: string | undefined, scheme: 'light' | 'dark'): Story => ({
    globals: { scheme },
    parameters: { ...meta.parameters, ...(seed ? { orisoSeed: seed } : {}) },
    play: everyInkReads,
});

export const DefaultDark = seeded(undefined, 'dark');
export const DefaultLight = seeded(undefined, 'light');
export const YellowDark = seeded('#f9a825', 'dark');
export const YellowLight = seeded('#f9a825', 'light');
export const BlueDark = seeded('#1565c0', 'dark');
export const BlueLight = seeded('#1565c0', 'light');

/**
 * Round 3 (Frank marked "Support address" in dark): at rest it draws nothing in brand red. With an invalid
 * e-mail the field's error label, outline, icon and helper text were the fixed #cc0000, 2.44:1 on the dark card.
 * They now take --admin-form-error (light keeps #cc0000).
 */
const invalidSupportAddressReads: Story['play'] = async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const title = await canvas.findByText(/^(Support-Adresse|Support address)$/);
    let card: HTMLElement | null = title;
    while (card && !card.querySelector('input')) card = card.parentElement;
    const scope = within(card as HTMLElement);
    await userEvent.click(scope.getAllByRole('button', { name: /Bearbeiten|Edit/ })[0]);
    const input = (card as HTMLElement).querySelector('input') as HTMLInputElement;
    await userEvent.type(input, 'not-an-email');
    await userEvent.tab();
    await scope.findByText(/E-Mail|email address/i, { selector: '.MuiFormHelperText-root' });
    await waitFor(() => expect(illegibleInk(card as HTMLElement)).toEqual([]), { timeout: 3000 });
};

const invalid = (seed: string | undefined, scheme: 'light' | 'dark'): Story => ({
    ...seeded(seed, scheme),
    play: invalidSupportAddressReads,
});

export const SupportAddressInvalidDefaultDark = invalid(undefined, 'dark');
export const SupportAddressInvalidYellowDark = invalid('#f9a825', 'dark');
export const SupportAddressInvalidBlueDark = invalid('#1565c0', 'dark');
export const SupportAddressInvalidDefaultLight = invalid(undefined, 'light');
