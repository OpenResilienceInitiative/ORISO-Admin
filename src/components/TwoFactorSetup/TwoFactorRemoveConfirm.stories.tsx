import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { ThemeProvider } from '@mui/material/styles';
import { orisoMuiTheme } from '../../theme/orisoMuiTheme';
import { TwoFactorType } from '../../enums/TwoFactorType';
import { TwoFactorRemoveConfirm } from './TwoFactorRemoveConfirm';

/**
 * Switching off two-factor authentication in My account (Admin#940): the password and a current
 * code are required. An e-mail factor first sends the code.
 */
const meta = {
    title: 'Organisms/TwoFactorSetup/RemoveConfirm',
    component: TwoFactorRemoveConfirm,
    parameters: { layout: 'centered' },
    args: { busy: false, codeSent: false, error: null, onSubmit: fn(), onCancel: fn() },
    decorators: [
        (Story) => (
            <ThemeProvider theme={orisoMuiTheme}>
                <div
                    style={{
                        width: 'min(520px, 92vw)',
                        padding: '24px',
                        background: 'var(--m3-surface-container-lowest, #ffffff)',
                        borderRadius: '12px',
                    }}
                >
                    <Story />
                </div>
            </ThemeProvider>
        ),
    ],
} satisfies Meta<typeof TwoFactorRemoveConfirm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AppFactor: Story = { args: { type: TwoFactorType.App } };

export const EmailFactorBeforeCode: Story = { args: { type: TwoFactorType.Email } };

export const EmailFactorCodeSent: Story = { args: { type: TwoFactorType.Email, codeSent: true } };

export const WrongPasswordOrCode: Story = { args: { type: TwoFactorType.App, error: 'invalid' } };

export const TooManyAttempts: Story = { args: { type: TwoFactorType.App, error: 'locked' } };
