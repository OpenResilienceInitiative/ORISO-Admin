import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeProvider } from '@mui/material/styles';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { CardEditable } from '../../CardEditable';
import { TraegerAddressField } from './index';
import { orisoMuiTheme } from '../../../theme/orisoMuiTheme';

interface HarnessProps {
    address?: string;
}

/** The field in the editable card that hosts it on Träger → Allgemein and in the Träger's own information. */
const Harness = ({ address }: HarnessProps) => (
    <ThemeProvider theme={orisoMuiTheme}>
        <div style={{ maxWidth: 425 }}>
            <CardEditable
                titleKey="tenants.add.mainTenantTitle"
                onSave={fn()}
                editMode
                initialValues={address === undefined ? {} : { address }}
            >
                <TraegerAddressField />
            </CardEditable>
        </div>
    </ThemeProvider>
);

const meta = {
    title: 'Molecules/Tenants/TraegerAddressField',
    component: Harness,
    parameters: { layout: 'padded' },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

const MISSING = /^(Adresse fehlt\.|Address missing\.)/;

/** No address yet: the hint says so, and that mails show the platform operator's address meanwhile. */
export const Missing: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(await canvas.findByText(MISSING)).toBeVisible();

        await userEvent.type(canvas.getByRole('textbox'), 'Nordstraße 5, 24103 Kiel');
        await waitFor(() => expect(canvas.queryByText(MISSING)).toBeNull());
    },
};

/** An address is stored: no hint. */
export const Stored: Story = {
    args: { address: 'Nordstraße 5, 24103 Kiel' },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('textbox')).toHaveValue('Nordstraße 5, 24103 Kiel');
        await expect(canvas.queryByText(MISSING)).toBeNull();
    },
};
