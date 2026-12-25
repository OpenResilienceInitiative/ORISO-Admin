import { describe, expect, it, vi } from 'vite-plus/test';
import { act, renderHook, waitFor } from '@testing-library/react';
import {
    InviteLinkError,
    TenantAdminOnboardingClient,
    TenantAdminOnboardingInviteDTO,
    TwoFactorCodeInvalidError,
} from '../../api/tenantOnboarding/tenantOnboarding';
import { OnboardingFieldError } from '../../api/onboardingFieldError';
import { useTenantAdminOnboardingFlow } from './useTenantAdminOnboardingFlow';

const subdomainFeature = vi.hoisted(() => ({ finished: true }));
vi.mock('../../config/subdomainFeature', () => ({
    get SUBDOMAINS_TECHNICALLY_FINISHED() {
        return subdomainFeature.finished;
    },
}));

const INVITE: TenantAdminOnboardingInviteDTO = {
    recipientEmail: 'admin@tenant.example',
    firstName: 'Erika',
    lastName: 'Beispiel',
    reservedTenantId: 21,
    tenantIdReservationToken: 'reservation-token-21',
    expiresAt: null,
    dpaContent: JSON.stringify({ de: '<p>AVV</p>' }),
};

const ORGANISATION = { name: 'Beispiel e.V.', subdomain: 'beispiel', address: 'Musterstraße 1, 12345 Musterstadt' };
const DPA = {
    accepted: true,
    signerName: 'Erika Beispiel',
    signerPosition: 'Geschäftsführung',
    signerEmail: 'admin@tenant.example',
    signerOrganisation: 'Beispiel e.V.',
};

const createClient = (overrides: Partial<TenantAdminOnboardingClient> = {}): TenantAdminOnboardingClient => ({
    getOnboardingInvite: vi.fn().mockResolvedValue(INVITE),
    registerTenantAdmin: vi.fn().mockResolvedValue({
        tenantId: 21,
        twoFactor: { secret: 'SECRET234567ABCDEFG', qrCodeBase64: null },
    }),
    activateTwoFactor: vi.fn().mockResolvedValue(undefined),
    ...overrides,
});

describe('useTenantAdminOnboardingFlow', () => {
    it('walks the happy path: loading → organisation → account → two-factor → done', async () => {
        const client = createClient();
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));

        expect(result.current.state.phase).toBe('loading');
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));
        expect(result.current.invite?.reservedTenantId).toBe(21);

        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));
        expect(result.current.state.phase).toBe('account');

        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });
        expect(result.current.state.phase).toBe('two-factor');
        expect(client.registerTenantAdmin).toHaveBeenCalledWith('raw-token', {
            organisation: ORGANISATION,
            dpa: DPA,
            account: { password: 'SecurePassword1!' },
            reservedTenantId: 21,
            tenantIdReservationToken: 'reservation-token-21',
        });

        await act(async () => {
            await result.current.submitTwoFactorCode('123456');
        });
        expect(result.current.state.phase).toBe('done');
        expect(client.activateTwoFactor).toHaveBeenCalledWith('raw-token', '123456');
    });

    it.each(['CONSUMED', 'REVOKED', 'EXPIRED', 'SUPERSEDED', 'INVALID'] as const)(
        'maps a %s link to a distinct link-error state on load',
        async (reason) => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockRejectedValue(new InviteLinkError(reason)),
            });
            const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));

            await waitFor(() => expect(result.current.state.phase).toBe('link-error'));
            expect(result.current.state.phase === 'link-error' && result.current.state.reason).toBe(reason);
        },
    );

    it.each([
        ['the reserved number', { reservedTenantId: undefined }],
        ['the reservation token', { tenantIdReservationToken: undefined }],
    ])('treats a new-Träger invite without %s as an INVALID link', async (_missing, gap) => {
        const client = createClient({ getOnboardingInvite: vi.fn().mockResolvedValue({ ...INVITE, ...gap }) });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));

        await waitFor(() => expect(result.current.state.phase).toBe('link-error'));
        expect(result.current.state.phase === 'link-error' && result.current.state.reason).toBe('INVALID');
    });

    it("keeps the invite's Träger number when the registration answers without one", async () => {
        const client = createClient({
            registerTenantAdmin: vi.fn().mockResolvedValue({ twoFactor: { secret: 'S', qrCodeBase64: null } }),
        });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));
        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));
        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });
        await act(async () => {
            await result.current.submitTwoFactorCode('123456');
        });

        expect(result.current.state).toEqual({ phase: 'done', tenantId: 21 });
    });

    it('treats a missing token as an INVALID link without calling the backend', async () => {
        const client = createClient();
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('', client));

        await waitFor(() => expect(result.current.state.phase).toBe('link-error'));
        expect(result.current.state.phase === 'link-error' && result.current.state.reason).toBe('INVALID');
        expect(client.getOnboardingInvite).not.toHaveBeenCalled();
    });

    it('keeps entered organisation data when navigating back from the account step', async () => {
        const client = createClient();
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));

        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));
        act(() => result.current.goBackToOrganisation());

        expect(result.current.state.phase).toBe('organisation');
        expect(result.current.organisation).toEqual(ORGANISATION);
        expect(result.current.dpa).toEqual(DPA);
    });

    it('moves to the CONSUMED link-error state when the registration loses the race, and blocks resubmits', async () => {
        const client = createClient({
            registerTenantAdmin: vi.fn().mockRejectedValue(new InviteLinkError('CONSUMED')),
        });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));

        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));
        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });

        expect(result.current.state.phase).toBe('link-error');
        expect(result.current.state.phase === 'link-error' && result.current.state.reason).toBe('CONSUMED');

        // The flow is terminal now: further submits must not reach the client again.
        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });
        expect(client.registerTenantAdmin).toHaveBeenCalledTimes(1);
    });

    it('shows a retryable submit error when the registration fails technically', async () => {
        const client = createClient({
            registerTenantAdmin: vi
                .fn()
                .mockRejectedValueOnce(new Error('CATCH_ALL'))
                .mockResolvedValueOnce({ tenantId: 21, twoFactor: { secret: 'S', qrCodeBase64: null } }),
        });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));

        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));
        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });

        expect(result.current.state.phase).toBe('account');
        expect(result.current.submitError).toBe('registration');

        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });
        expect(result.current.state.phase).toBe('two-factor');
        expect(result.current.submitError).toBeNull();
    });

    it('keeps the two-factor step retryable after an invalid code but hard-fails on a dead link', async () => {
        const client = createClient({
            activateTwoFactor: vi
                .fn()
                .mockRejectedValueOnce(new TwoFactorCodeInvalidError())
                .mockRejectedValueOnce(new InviteLinkError('REVOKED')),
        });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));
        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));
        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });

        await act(async () => {
            await result.current.submitTwoFactorCode('000000');
        });
        expect(result.current.state.phase).toBe('two-factor');
        expect(result.current.submitError).toBe('two-factor-code');

        await act(async () => {
            await result.current.submitTwoFactorCode('123456');
        });
        expect(result.current.state.phase).toBe('link-error');
        expect(result.current.state.phase === 'link-error' && result.current.state.reason).toBe('REVOKED');
    });

    it('maps a transient load failure to the retryable load-error state, and retry re-resolves', async () => {
        const getOnboardingInvite = vi
            .fn()
            .mockRejectedValueOnce(new Error('TENANT_ONBOARDING_HTTP_503'))
            .mockResolvedValueOnce(INVITE);
        const client = createClient({ getOnboardingInvite });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));

        // NOT the terminal INVALID link error — a network hiccup is retryable.
        await waitFor(() => expect(result.current.state.phase).toBe('load-error'));

        act(() => result.current.retryLoad());
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));
        expect(getOnboardingInvite).toHaveBeenCalledTimes(2);
    });

    it('ignores retryLoad outside the load-error state', async () => {
        const client = createClient();
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));

        act(() => result.current.retryLoad());

        expect(result.current.state.phase).toBe('organisation');
        expect(client.getOnboardingInvite).toHaveBeenCalledTimes(1);
    });

    it('guards against double-submits while the registration is in flight', async () => {
        let resolveRegistration!: (value: unknown) => void;
        const registerTenantAdmin = vi.fn().mockImplementation(
            () =>
                new Promise((resolve) => {
                    resolveRegistration = resolve;
                }),
        );
        const client = createClient({ registerTenantAdmin });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));
        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));

        let first!: Promise<void>;
        act(() => {
            first = result.current.submitAccount('SecurePassword1!');
        });
        // Second click while the first request is still running: must be a no-op.
        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });
        expect(registerTenantAdmin).toHaveBeenCalledTimes(1);

        await act(async () => {
            resolveRegistration({ tenantId: 21, twoFactor: { secret: 'S', qrCodeBase64: null } });
            await first;
        });
        expect(result.current.state.phase).toBe('two-factor');
    });

    it('guards against double-submits while the 2FA activation is in flight', async () => {
        let resolveActivation!: () => void;
        const activateTwoFactor = vi.fn().mockImplementation(
            () =>
                new Promise<void>((resolve) => {
                    resolveActivation = resolve;
                }),
        );
        const client = createClient({ activateTwoFactor });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));
        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));
        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });

        let first!: Promise<void>;
        act(() => {
            first = result.current.submitTwoFactorCode('123456');
        });
        await act(async () => {
            await result.current.submitTwoFactorCode('123456');
        });
        expect(activateTwoFactor).toHaveBeenCalledTimes(1);

        await act(async () => {
            resolveActivation();
            await first;
        });
        expect(result.current.state.phase).toBe('done');
    });

    it('resumes a consumed-but-2FA-pending link directly at the 2FA step (#569 resume contract)', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                phase: 'PENDING_2FA_ACTIVATION',
                twoFactor: { secret: 'RESUMESECRET234567', qrCodeBase64: null },
            }),
        });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));

        await waitFor(() => expect(result.current.state.phase).toBe('two-factor'));
        const { state } = result.current;
        expect(state.phase === 'two-factor' && state.result).toEqual({
            tenantId: 21,
            twoFactor: { secret: 'RESUMESECRET234567', qrCodeBase64: null },
            resumed: true,
        });

        // The resumed step completes like the normal one.
        await act(async () => {
            await result.current.submitTwoFactorCode('123456');
        });
        expect(result.current.state.phase).toBe('done');
        expect(client.registerTenantAdmin).not.toHaveBeenCalled();
    });

    it('resumes without re-issued setup material as verify-only (twoFactor null)', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({ ...INVITE, phase: 'PENDING_2FA_ACTIVATION' }),
        });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));

        await waitFor(() => expect(result.current.state.phase).toBe('two-factor'));
        const { state } = result.current;
        expect(state.phase === 'two-factor' && state.result.twoFactor).toBeNull();
        expect(state.phase === 'two-factor' && state.result.resumed).toBe(true);
    });

    it('ignores organisation/account submits before the invite is loaded', async () => {
        const client = createClient({
            getOnboardingInvite: vi.fn().mockReturnValue(new Promise(() => {})),
        });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));

        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));
        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });

        expect(result.current.state.phase).toBe('loading');
        expect(client.registerTenantAdmin).not.toHaveBeenCalled();
    });

    it('forwarded delegation (#723): continues without a consent act and registers the forwarded state', async () => {
        const client = createClient();
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));

        const forward = {
            signUrl: 'https://app.example.org/dpa-sign/fwd-token',
            expiresAt: '2026-08-29T14:31:07',
            recipientEmail: 'legal@example.org',
        };
        act(() => result.current.markDpaForwarded(forward));
        expect(result.current.dpaForward).toEqual(forward);

        act(() => result.current.submitOrganisationDpa(ORGANISATION, null));
        expect(result.current.state.phase).toBe('account');

        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });
        expect(result.current.state.phase).toBe('two-factor');
        // Unchanged request shape: the forwarded case just sends accepted:false
        // with no signer identity — the server authorises it against its own
        // record of the forward, never against a client-sent flag.
        expect(client.registerTenantAdmin).toHaveBeenCalledWith(
            'raw-token',
            expect.objectContaining({
                organisation: ORGANISATION,
                dpa: {
                    accepted: false,
                    signerName: '',
                    signerPosition: '',
                    signerEmail: '',
                    signerOrganisation: '',
                },
            }),
        );
        const sent = (client.registerTenantAdmin as ReturnType<typeof vi.fn>).mock.calls[0][1];
        expect(sent.dpa).not.toHaveProperty('forwarded');
    });

    it('refuses to leave the DPA step without either a consent act or a declared forward', async () => {
        const client = createClient();
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));

        act(() => result.current.submitOrganisationDpa(ORGANISATION, null));

        expect(result.current.state.phase).toBe('organisation');
        expect(client.registerTenantAdmin).not.toHaveBeenCalled();
    });

    it('declaring the forward drops a previously entered self-signature', async () => {
        const client = createClient();
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));

        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));
        act(() => result.current.goBackToOrganisation());
        act(() =>
            result.current.markDpaForwarded({
                signUrl: 'https://app.example.org/dpa-sign/fwd-token',
                expiresAt: null,
                recipientEmail: null,
            }),
        );

        expect(result.current.dpa).toBeNull();

        act(() => result.current.submitOrganisationDpa(ORGANISATION, null));
        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });
        expect(client.registerTenantAdmin).toHaveBeenCalledWith(
            'raw-token',
            expect.objectContaining({ dpa: expect.objectContaining({ accepted: false, signerName: '' }) }),
        );
    });

    describe('restores the DPA state the server recorded (#1065)', () => {
        it('a forwarded invite re-enters the on-hold view after a reload, not the consent step', async () => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({ ...INVITE, dpaForwardedAt: '2026-09-24T16:05:30' }),
            });
            const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
            await waitFor(() => expect(result.current.state.phase).toBe('organisation'));

            expect(result.current.dpaForward).not.toBeNull();
            expect(result.current.dpaForward?.recipientEmail).toBeNull();
            expect(result.current.dpaConfirmed).toBe(false);

            act(() => result.current.submitOrganisationDpa(ORGANISATION, null));
            expect(result.current.state.phase).toBe('account');
            await act(async () => {
                await result.current.submitAccount('SecurePassword1!');
            });
            expect(client.registerTenantAdmin).toHaveBeenCalledWith(
                'raw-token',
                expect.objectContaining({ dpa: expect.objectContaining({ accepted: false }) }),
            );
        });

        it('a confirmed invite skips the consent act and continues to the account step', async () => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({
                    ...INVITE,
                    dpaForwardedAt: '2026-09-24T16:05:30',
                    dpaSignedAt: '2026-09-25T09:12:00',
                }),
            });
            const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
            await waitFor(() => expect(result.current.state.phase).toBe('organisation'));

            expect(result.current.dpaConfirmed).toBe(true);
            // Confirmed wins over forwarded: no waiting view, no signature mail promised.
            expect(result.current.dpaForward).toBeNull();

            act(() => result.current.submitOrganisationDpa(ORGANISATION, null));
            expect(result.current.state.phase).toBe('account');
            await act(async () => {
                await result.current.submitAccount('SecurePassword1!');
            });
            expect(result.current.state.phase).toBe('two-factor');
            expect(client.registerTenantAdmin).toHaveBeenCalledWith(
                'raw-token',
                expect.objectContaining({
                    organisation: ORGANISATION,
                    dpa: expect.objectContaining({ accepted: false }),
                }),
            );
        });

        it('an untouched invite still starts at the consent step', async () => {
            const client = createClient({
                getOnboardingInvite: vi.fn().mockResolvedValue({ ...INVITE, dpaForwardedAt: null, dpaSignedAt: null }),
            });
            const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
            await waitFor(() => expect(result.current.state.phase).toBe('organisation'));

            expect(result.current.dpaForward).toBeNull();
            expect(result.current.dpaConfirmed).toBe(false);
            act(() => result.current.submitOrganisationDpa(ORGANISATION, null));
            expect(result.current.state.phase).toBe('organisation');
        });
    });
});

describe('onboarding email gate', () => {
    const twoFactor = {
        secret: null,
        qrCodeBase64: null,
        methods: ['EMAIL', 'APP'] as const,
        defaultMethod: 'EMAIL' as const,
    };
    const pendingClient = (overrides: Partial<Parameters<typeof createClient>[0]> = {}) =>
        createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({ ...INVITE, phase: 'PENDING_2FA_ACTIVATION', twoFactor }),
            sendTwoFactorEmail: vi.fn().mockResolvedValue(undefined),
            ...overrides,
        });

    it('carries resumed capabilities, keeps sending separate from successful activation', async () => {
        const client = pendingClient();
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('two-factor'));
        expect(result.current.state.phase === 'two-factor' && result.current.state.result.twoFactor).toEqual(twoFactor);
        await act(async () => {
            await result.current.sendTwoFactorEmail();
        });
        expect(client.sendTwoFactorEmail).toHaveBeenCalledWith('raw-token');
        expect(result.current.state.phase).toBe('two-factor');
        expect(client.activateTwoFactor).not.toHaveBeenCalled();
        await act(async () => {
            await result.current.submitTwoFactorCode('123456', 'EMAIL');
        });
        expect(client.activateTwoFactor).toHaveBeenCalledWith('raw-token', '123456', 'EMAIL');
        expect(result.current.state.phase).toBe('done');
    });

    it('keeps the gate pending on send and code failure', async () => {
        const client = pendingClient({
            sendTwoFactorEmail: vi.fn().mockRejectedValue(new Error('unavailable')),
            activateTwoFactor: vi.fn().mockRejectedValue(new TwoFactorCodeInvalidError()),
        });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('two-factor'));
        await act(async () => {
            await expect(result.current.sendTwoFactorEmail()).rejects.toThrow('unavailable');
        });
        expect(result.current.state.phase).toBe('two-factor');
        expect(result.current.submitError).toBe('two-factor');
        await act(async () => {
            await result.current.submitTwoFactorCode('000000', 'EMAIL');
        });
        expect(result.current.state.phase).toBe('two-factor');
        expect(result.current.submitError).toBe('two-factor-code');
    });

    it('rejects email sending for a legacy app-only capability', async () => {
        const client = pendingClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                phase: 'PENDING_2FA_ACTIVATION',
                twoFactor: { secret: 'LEGACY', qrCodeBase64: null },
            }),
        });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('two-factor'));
        await expect(result.current.sendTwoFactorEmail()).rejects.toThrow();
        expect(client.sendTwoFactorEmail).not.toHaveBeenCalled();
    });
});

describe('email request guards', () => {
    it('does not send twice while the first request is pending or after a terminal link error', async () => {
        let rejectSend!: (error: unknown) => void;
        const sendTwoFactorEmail = vi.fn().mockImplementation(
            () =>
                new Promise<void>((_resolve, reject) => {
                    rejectSend = reject;
                }),
        );
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                phase: 'PENDING_2FA_ACTIVATION',
                twoFactor: { secret: null, qrCodeBase64: null, methods: ['EMAIL', 'APP'], defaultMethod: 'EMAIL' },
            }),
            sendTwoFactorEmail,
        });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('two-factor'));
        let pending!: Promise<void>;
        act(() => {
            pending = result.current.sendTwoFactorEmail();
        });
        await expect(result.current.sendTwoFactorEmail()).rejects.toThrow();
        expect(sendTwoFactorEmail).toHaveBeenCalledTimes(1);
        await act(async () => {
            const failure = expect(pending).rejects.toBeInstanceOf(InviteLinkError);
            rejectSend(new InviteLinkError('REVOKED'));
            await failure;
        });
        expect(result.current.state.phase).toBe('link-error');
        await expect(result.current.sendTwoFactorEmail()).rejects.toThrow();
        expect(sendTwoFactorEmail).toHaveBeenCalledTimes(1);
    });
});

describe('second-factor requests across token changes', () => {
    it.each([
        ['send', 'success'],
        ['send', 'failure'],
        ['verify', 'success'],
        ['verify', 'failure'],
    ] as const)('isolates a stale %s %s from the new token and its pending request', async (action, outcome) => {
        const deferred = () => {
            let resolve!: () => void;
            let reject!: (error: unknown) => void;
            const promise = new Promise<void>((resolvePromise, rejectPromise) => {
                resolve = resolvePromise;
                reject = rejectPromise;
            });
            return { promise, resolve, reject };
        };
        const oldRequest = deferred();
        const newRequest = deferred();
        const sendTwoFactorEmail = vi
            .fn()
            .mockImplementation((token: string) => (token === 'old-token' ? oldRequest.promise : newRequest.promise));
        const client = createClient({
            getOnboardingInvite: vi.fn().mockResolvedValue({
                ...INVITE,
                phase: 'PENDING_2FA_ACTIVATION',
                twoFactor: { secret: null, qrCodeBase64: null, methods: ['EMAIL', 'APP'], defaultMethod: 'EMAIL' },
            }),
            sendTwoFactorEmail,
            activateTwoFactor: vi.fn().mockReturnValue(oldRequest.promise),
        });
        const { result, rerender } = renderHook(({ token }) => useTenantAdminOnboardingFlow(token, client), {
            initialProps: { token: 'old-token' },
        });
        await waitFor(() => expect(result.current.state.phase).toBe('two-factor'));
        let oldCall!: Promise<void>;
        act(() => {
            oldCall = (
                action === 'send'
                    ? result.current.sendTwoFactorEmail()
                    : result.current.submitTwoFactorCode('123456', 'EMAIL')
            ).catch(() => {});
        });
        rerender({ token: 'new-token' });
        await waitFor(() => expect(result.current.state.phase).toBe('two-factor'));
        expect(result.current.busy).toBe(false);
        let newCall!: Promise<void>;
        act(() => {
            newCall = result.current.sendTwoFactorEmail();
        });
        expect(result.current.busy).toBe(true);
        await act(async () => {
            if (outcome === 'failure') oldRequest.reject(new InviteLinkError('REVOKED'));
            else oldRequest.resolve();
            await oldCall;
        });
        expect(result.current.state.phase).toBe('two-factor');
        expect(result.current.submitError).toBeNull();
        expect(result.current.busy).toBe(true);
        await act(async () => {
            newRequest.resolve();
            await newCall;
        });
        expect(result.current.busy).toBe(false);
        expect(result.current.state.phase).toBe('two-factor');
    });
});

describe('useTenantAdminOnboardingFlow field refusals', () => {
    const submitWith = async (reason: string) => {
        const client = createClient({
            registerTenantAdmin: vi.fn().mockRejectedValue(new OnboardingFieldError(reason)),
        });
        const { result } = renderHook(() => useTenantAdminOnboardingFlow('raw-token', client));
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));
        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));
        await act(async () => {
            await result.current.submitAccount('SecurePassword1!');
        });
        return result;
    };

    it.each(['SUBDOMAIN_NOT_UNIQUE', 'SUBDOMAIN_INVALID'])(
        'returns to the organisation step on %s and keeps what was entered',
        async (reason) => {
            const result = await submitWith(reason);
            expect(result.current.state.phase).toBe('organisation');
            expect(result.current.fieldError?.field).toBe('subdomain');
            expect(result.current.organisation).toEqual(ORGANISATION);
        },
    );

    it('stays on the account step for a refused password', async () => {
        const result = await submitWith('PASSWORD_NOT_VALID');
        expect(result.current.state.phase).toBe('account');
        expect(result.current.fieldError?.field).toBe('password');
    });

    it('does not send the person to a hidden subdomain field', async () => {
        subdomainFeature.finished = false;
        const result = await submitWith('SUBDOMAIN_NOT_UNIQUE');
        expect(result.current.state.phase).toBe('account');
        expect(result.current.submitError).toBe('registration');
        subdomainFeature.finished = true;
    });
});

describe('useTenantAdminOnboardingFlow: a refusal that arrives after the link changed', () => {
    it.each([
        ['a field refusal', new OnboardingFieldError('SUBDOMAIN_NOT_UNIQUE')],
        ['a failed request', new Error('boom')],
    ])('ignores %s of the previous invite', async (_name, refusal) => {
        let reject!: (error: Error) => void;
        const client = createClient({
            registerTenantAdmin: vi.fn(
                () =>
                    new Promise<never>((_resolve, fail) => {
                        reject = fail;
                    }),
            ),
        });
        const { result, rerender } = renderHook(({ token }) => useTenantAdminOnboardingFlow(token, client), {
            initialProps: { token: 'first-token' },
        });
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));
        act(() => result.current.submitOrganisationDpa(ORGANISATION, DPA));
        let pending!: Promise<void>;
        act(() => {
            pending = result.current.submitAccount('SecurePassword1!');
        });
        // Away and back again: the token alone cannot tell that the request is old.
        rerender({ token: 'second-token' });
        rerender({ token: 'first-token' });
        await waitFor(() => expect(result.current.state.phase).toBe('organisation'));

        await act(async () => {
            reject(refusal);
            await pending;
        });

        expect(result.current.fieldError).toBeNull();
        expect(result.current.submitError).toBeNull();
    });
});
