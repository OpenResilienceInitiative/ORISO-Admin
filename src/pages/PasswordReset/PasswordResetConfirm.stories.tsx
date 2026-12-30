import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, userEvent, within } from 'storybook/test';
import { ThemeProvider } from '@mui/material/styles';
import { findPopup, popupsOf } from '../../test/storyPopups';
import { orisoMuiTheme } from '../../theme/orisoMuiTheme';
import { PasswordResetConfirmForm } from './PasswordResetConfirm';

const meta = {
    title: 'Pages/Authentication/AdminPasswordReset/Confirm',
    component: PasswordResetConfirmForm,
    parameters: {
        layout: 'centered',
        msw: {
            handlers: [
                http.post('*/service/users/password-reset/confirm', () => new HttpResponse(null, { status: 204 })),
            ],
        },
    },
    decorators: [
        (Story) => (
            <ThemeProvider theme={orisoMuiTheme}>
                <div style={{ width: 360 }}>
                    <Story />
                </div>
            </ThemeProvider>
        ),
    ],
    args: { tokenOverride: 'storybook-one-time-token' },
} satisfies Meta<typeof PasswordResetConfirmForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const InvalidLink: Story = {
    args: { tokenOverride: '' },
};

/** A used-up or expired link (a bare 400): one error pop-up titled "Passwort zurücksetzen", and the way out stays in the page. */
export const RejectedLink: Story = {
    parameters: {
        msw: {
            handlers: [
                http.post('*/service/users/password-reset/confirm', () => new HttpResponse(null, { status: 400 })),
            ],
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.type(canvas.getByLabelText(/^(Neues Passwort|New password)$/i), 'StorybookPassword1!');
        await userEvent.type(
            canvas.getByLabelText(/^(Neues Passwort wiederholen|Repeat new password)$/i),
            'StorybookPassword1!',
        );
        await userEvent.click(canvas.getByRole('button', { name: /^(Passwort festlegen|Set password)$/i }));
        const popup = await findPopup(canvasElement, 'Dieser Link ist abgelaufen oder wurde schon benutzt.', 'error');
        await expect(popup).toHaveTextContent('Passwort zurücksetzen');
        await expect(popupsOf(canvasElement)).toHaveLength(1);
        const recovery = canvas.getByRole('link', { name: /^(Neuen Link anfordern|Request a new reset link)$/i });
        await expect(recovery).toBeVisible();
        await expect(recovery).toHaveAttribute('href', '/admin/password-reset');
    },
};
