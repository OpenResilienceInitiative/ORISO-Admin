import { describe, expect, it, vi } from 'vite-plus/test';
import { fetchData } from '../fetchData';
import { OnboardingFieldError } from '../onboardingFieldError';
import { createHttpTenantAdminOnboardingClient, InviteLinkError } from './tenantOnboarding';

vi.mock('../fetchData', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../fetchData')>()),
    fetchData: vi.fn(),
}));

const register = () =>
    createHttpTenantAdminOnboardingClient()
        .registerTenantAdmin('tok', { account: { password: 'x' } })
        .catch((error) => error);

describe('tenant onboarding register refusals', () => {
    it.each(['SUBDOMAIN_NOT_UNIQUE', 'SUBDOMAIN_INVALID', 'EMAIL_NOT_AVAILABLE', 'PASSWORD_NOT_VALID'])(
        'keeps %s as a field error, not a dead link',
        async (reason) => {
            vi.mocked(fetchData).mockRejectedValue(
                new Response(null, { status: 409, headers: { 'X-Reason': reason } }),
            );
            const failure = await register();
            expect(failure).toBeInstanceOf(OnboardingFieldError);
            expect(failure.reason).toBe(reason);
        },
    );

    it('still treats a 409 without a reason as a used link', async () => {
        vi.mocked(fetchData).mockRejectedValue(new Response(null, { status: 409 }));
        expect(await register()).toBeInstanceOf(InviteLinkError);
    });
});
