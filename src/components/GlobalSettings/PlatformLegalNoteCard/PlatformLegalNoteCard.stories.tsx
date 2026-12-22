import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- Storybook subpath export.
import { expect, fn, userEvent, within } from 'storybook/test';
import { ThemeProvider } from '@mui/material/styles';
import { orisoMuiTheme } from '../../../theme/orisoMuiTheme';
import i18n from '../../../i18n';
import { PlatformLegalNoteCard } from '.';

/** ORISO-Admin#698: the platform's own note behind the legal links on the login screen. */
const meta = {
    title: 'Settings/Einstellungen/Globale Konfigurationen/PlatformLegalNoteCard',
    id: 'organisms-globalsettings-platformlegalnotecard',
    component: PlatformLegalNoteCard,
    decorators: [
        (Story) => (
            <ThemeProvider theme={orisoMuiTheme}>
                <Story />
            </ThemeProvider>
        ),
    ],
    args: {
        value: {
            imprint: { de: 'Diese Plattform betreibt der Beispielverein e. V.' },
            dataProtection: { de: 'Bei der Anmeldung verarbeiten wir nur, was dafür nötig ist.' },
        },
        onSave: fn(),
    },
    beforeEach: async () => {
        const previousLanguage = i18n.language;
        await i18n.changeLanguage('de');
        return () => i18n.changeLanguage(previousLanguage);
    },
} satisfies Meta<typeof PlatformLegalNoteCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Maintained: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('radio', { name: /^EN –/ }));
        await expect(canvas.getByRole('textbox', { name: 'Plattform-Impressum' })).toHaveValue('');
    },
};

export const NothingMaintained: Story = { args: { value: { imprint: {}, dataProtection: {} } } };

export const NotPlatformAdmin: Story = { args: { value: undefined, disabled: true } };
