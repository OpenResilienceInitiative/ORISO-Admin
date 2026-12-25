import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { ThemeProvider } from '@mui/material/styles';
import { expect } from 'storybook/test';
import { orisoMuiTheme } from '../../theme/orisoMuiTheme';
import { MandatoryTwoFactorSetup } from './MandatoryTwoFactorSetup';
import { UserRole } from '../../enums/UserRole';
import { setStoryAuth } from '../../utils/storybook/adminStoryDecorators';
import { clearSessionTokens } from '../../api/auth/tokenSessionStore';

/**
 * The screen a gated administrator sees instead of the admin area (#891).
 *
 * Tenant- and agency-admins without an active second factor get this in place
 * of every route, so the states worth reviewing are exactly the ones an admin
 * can be stuck in: enrolment available, and enrolment unavailable because the
 * account has no 2FA capability at all.
 *
 * There is no "skip" story because there is no skip: the only ways off this
 * screen are completing enrolment or logging out through the sidebar.
 */
const meta = {
    title: 'Pages/MandatoryTwoFactorSetup',
    component: MandatoryTwoFactorSetup,
    parameters: { layout: 'fullscreen' },
    decorators: [
        (Story) => (
            <ThemeProvider theme={orisoMuiTheme}>
                <Story />
            </ThemeProvider>
        ),
    ],
} satisfies Meta<typeof MandatoryTwoFactorSetup>;

export default meta;
type Story = StoryObj<typeof meta>;

const userData = (twoFactorAuth: Record<string, unknown>) => ({
    email: 'traeger.admin@example.org',
    firstname: 'Erika',
    lastname: 'Beispiel',
    username: 'traeger-admin',
    twoFactorAuth,
});

const withUserData = (twoFactorAuth: Record<string, unknown>) => ({
    msw: {
        handlers: [http.get('*/service/users/data', () => HttpResponse.json(userData(twoFactorAuth)))],
    },
});

const inactiveAppFactor = {
    isEnabled: true,
    isActive: false,
    isToEncourage: true,
    qrCode: '',
    secret: 'stub-secret',
    type: 'APP',
};

/** The ordinary case: a Träger-Admin who has not enrolled yet. */
export const EnrolmentRequired: Story = {
    parameters: withUserData(inactiveAppFactor),
};

export const StatisticsReader: Story = {
    beforeEach: ({ msw }) => {
        setStoryAuth([UserRole.StatisticsReader]);
        msw.use(
            http.get('*/service/users/data', () =>
                HttpResponse.json(userData({ ...inactiveAppFactor, secret: 'story-authenticator!' })),
            ),
        );
        return clearSessionTokens;
    },
    play: async ({ canvas }) => {
        const secret = await canvas.findByTestId('totp-secret');
        await expect(secret).toBeVisible();
        await expect(secret.textContent?.replace(/\s/g, '')).toHaveLength(32);
        await expect(
            canvas.getByText(/Richten Sie eine Authenticator-App ein|Set up an authenticator app/),
        ).toBeVisible();
        await expect(canvas.queryByRole('radio', { name: /E-Mail-Adresse|E-mail address/ })).toBeNull();
        await expect(canvas.queryByRole('button', { name: /Code per E-Mail senden|Send code by email/ })).toBeNull();
    },
};

/**
 * 2FA is switched off for the account's realm role, so the admin cannot enrol
 * and cannot get in either. The error tells them that rather than leaving them
 * on a switch that does nothing.
 */
export const EnrolmentUnavailable: Story = {
    parameters: withUserData({
        isEnabled: false,
        isActive: false,
        isToEncourage: false,
        qrCode: '',
        secret: '',
        type: 'APP',
    }),
};

/**
 * 320px, the narrowest width the issue's test plan asks the setup to stay
 * usable at. The wider 412px case is covered by the toolbar's Phone 390 /
 * Tablet 768 options on the story above.
 */
export const Narrow320: Story = {
    ...EnrolmentRequired,
    globals: { viewport: { value: 'width320', isRotated: false } },
    parameters: {
        ...EnrolmentRequired.parameters,
        viewport: {
            // 320 is not one of the project's standard device widths
            // (.storybook/preview.tsx) — the ticket names it explicitly.
            options: { width320: { name: 'Issue 320', styles: { width: '320px', height: '740px' } } },
        },
    },
};
