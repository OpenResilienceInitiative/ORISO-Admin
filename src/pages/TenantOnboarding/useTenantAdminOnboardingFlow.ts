import { useCallback, useEffect, useRef, useState } from 'react';
import {
    AccountSetupPasswordError,
    AccountSetupPasswordRejection,
    completeExistingAccountSetup,
    DpaAcceptanceData,
    InviteLinkError,
    InviteLinkErrorReason,
    OnboardingTwoFactorMethod,
    OnboardingTwoFactorSetup,
    OrganisationData,
    TenantAdminOnboardingClient,
    TenantAdminOnboardingInviteDTO,
} from '../../api/tenantOnboarding/tenantOnboarding';
import { OnboardingFieldError } from '../../api/onboardingFieldError';
import { resolveUserSaveFieldError, type ServerFieldError } from '../../utils/userSaveErrorMessageKey';
import { SUBDOMAINS_TECHNICALLY_FINISHED } from '../../config/subdomainFeature';
import { TwoFactorCodeInvalidError } from '../../api/tenantOnboarding/TwoFactorCodeInvalidError';

/**
 * Data the 2FA step runs on. `twoFactor` is `null` when a resumed link did
 * not re-issue the setup material — the step then renders verify-only.
 */
export interface TwoFactorStepData {
    /** Unknown when a resumed invite names no Träger. */
    tenantId?: number;
    twoFactor: OnboardingTwoFactorSetup | null;
    /** True when the step was entered by resuming a consumed-but-2FA-pending link. */
    resumed: boolean;
}

/**
 * Flow state of the public tenant-admin onboarding (TEN-INV U8, #571).
 *
 * `link-error` is terminal: consumed/revoked/expired/unknown links render a
 * distinct error state and every further submit is a no-op — a dead link can
 * never be resubmitted, also not when the invite dies mid-flow (registration
 * losing a race against a concurrent consumption/revocation).
 *
 * `load-error` is NOT terminal (#569 hardening): a transient failure while
 * resolving the link (network down, 5xx) must not masquerade as "link
 * invalid" — it renders a retryable error instead.
 *
 * Resume (#569 hardening): when the resolve reports
 * `phase: PENDING_2FA_ACTIVATION`, the registration already happened and the
 * flow re-enters directly at the 2FA step.
 */
export type TenantAdminOnboardingState =
    | { phase: 'loading' }
    | { phase: 'load-error' }
    | { phase: 'link-error'; reason: InviteLinkErrorReason }
    | { phase: 'organisation' }
    | { phase: 'account' }
    | { phase: 'two-factor'; result: TwoFactorStepData }
    | { phase: 'done'; tenantId?: number };

/** Which submit failed retryably; link-death is modelled in the state instead. */
export type TenantAdminOnboardingSubmitError = 'registration' | 'two-factor-code' | 'two-factor' | null;

/**
 * Declared delegation of the DPA signature (#723). The forward is recorded
 * SERVER-SIDE on the invite when the forward endpoint is called; this state is
 * only the wizard's local echo of it, so the step can render the on-hold view
 * and the register call may send `accepted: false` (which the backend accepts
 * solely because its own `dpa_forwarded_at` is set — never on a client claim).
 */
export interface WizardDpaForwardState {
    /** Null when restored from the server after a reload — the link itself is never re-sent. */
    signUrl: string | null;
    expiresAt: string | null;
    /** Recipient of the forward mail; null when the link was shared manually. */
    recipientEmail: string | null;
    /** True when the link exists but its mail could not be sent (502). */
    mailFailed?: boolean;
}

/**
 * The DPA payload without an own consent act (forwarded or already confirmed):
 * no signer identity — the signature comes through the public sign link.
 */
const NO_OWN_CONSENT_DPA: DpaAcceptanceData = {
    accepted: false,
    signerName: '',
    signerPosition: '',
    signerEmail: '',
    signerOrganisation: '',
};

/** The Träger the invite is about: the joined one or the reserved new one. */
const invitedTenantId = (invite: TenantAdminOnboardingInviteDTO): number | undefined =>
    (invite.joinsExistingTenant ? invite.tenantId : invite.reservedTenantId) ?? invite.tenantId;

export const useTenantAdminOnboardingFlow = (inviteToken: string, client: TenantAdminOnboardingClient) => {
    const [state, setState] = useState<TenantAdminOnboardingState>({ phase: 'loading' });
    const [invite, setInvite] = useState<TenantAdminOnboardingInviteDTO | null>(null);
    const [organisation, setOrganisation] = useState<OrganisationData | null>(null);
    const [dpa, setDpa] = useState<DpaAcceptanceData | null>(null);
    const [dpaForward, setDpaForward] = useState<WizardDpaForwardState | null>(null);
    // The representative already confirmed (server-side `dpaSignedAt`, #1065).
    const [dpaConfirmed, setDpaConfirmed] = useState(false);
    const [submitError, setSubmitError] = useState<TenantAdminOnboardingSubmitError>(null);
    // The server refused one value: shown on the step that owns the field.
    const [fieldError, setFieldError] = useState<ServerFieldError | null>(null);
    // The server refused the chosen password (existing-account setup); the link stays usable.
    const [passwordRejection, setPasswordRejection] = useState<AccountSetupPasswordRejection | null>(null);
    const [busy, setBusy] = useState(false);
    // Bumping re-runs the resolve effect — the retry for transient load failures.
    const [loadAttempt, setLoadAttempt] = useState(0);

    // Read through refs inside the async submits so a stale closure can never
    // resubmit a flow that has meanwhile hit a terminal state, and an
    // in-flight submit can never be doubled by a second click.
    const stateRef = useRef(state);
    stateRef.current = state;
    const busyRef = useRef(false);
    const inviteTokenRef = useRef(inviteToken);
    inviteTokenRef.current = inviteToken;
    // A token may change A → B → A while a request is pending; identity alone
    // cannot tell that the original flow is gone.
    const twoFactorGenerationRef = useRef({ token: inviteToken, generation: 0 });
    if (twoFactorGenerationRef.current.token !== inviteToken) {
        twoFactorGenerationRef.current = {
            token: inviteToken,
            generation: twoFactorGenerationRef.current.generation + 1,
        };
    }
    useEffect(() => {
        busyRef.current = false;
        setBusy(false);
        setSubmitError(null);
        setFieldError(null);
        setPasswordRejection(null);
    }, [inviteToken]);

    useEffect(() => {
        let cancelled = false;

        if (!inviteToken) {
            setState({ phase: 'link-error', reason: 'INVALID' });
            return undefined;
        }

        setState({ phase: 'loading' });
        client
            .getOnboardingInvite(inviteToken)
            .then((loaded) => {
                if (cancelled) return;
                setInvite(loaded);
                if (loaded.onboardingPurpose === 'EXISTING_ACCOUNT_SETUP') {
                    // Existing identity: no tenant reservation, DPA or provisioning-only TOTP.
                    setSubmitError(null);
                    setState({ phase: 'account' });
                    return;
                }
                if (loaded.phase === 'PENDING_2FA_ACTIVATION') {
                    // Resume: registration already happened; only the 2FA
                    // activation is open (#569 resume contract).
                    setState({
                        phase: 'two-factor',
                        result: {
                            tenantId: invitedTenantId(loaded),
                            twoFactor: loaded.twoFactor ?? null,
                            resumed: true,
                        },
                    });
                    return;
                }
                // Joining an existing Träger skips organisation and DPA.
                if (loaded.joinsExistingTenant) {
                    setState({ phase: 'account' });
                    return;
                }
                // A new Träger is registered against its reservation; without it the link cannot work.
                if (loaded.reservedTenantId == null || !loaded.tenantIdReservationToken) {
                    setState({ phase: 'link-error', reason: 'INVALID' });
                    return;
                }
                // The forward/confirmation lives on the invite, not in this tab (#1065).
                setDpaConfirmed(Boolean(loaded.dpaSignedAt));
                if (!loaded.dpaSignedAt && loaded.dpaForwardedAt) {
                    setDpaForward({ signUrl: null, expiresAt: null, recipientEmail: null });
                }
                setState({ phase: 'organisation' });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                if (error instanceof InviteLinkError) {
                    setState({ phase: 'link-error', reason: error.reason });
                    return;
                }
                // Transient failure (network, 5xx): retryable, NOT "invalid".
                setState({ phase: 'load-error' });
            });

        return () => {
            cancelled = true;
        };
        // The invite is resolved once per token/attempt; the client is stable by contract.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inviteToken, loadAttempt]);

    const retryLoad = useCallback(() => {
        if (stateRef.current.phase !== 'load-error') {
            return;
        }
        setLoadAttempt((attempt) => attempt + 1);
    }, []);

    /**
     * Declares "not authorised to sign" (#723): remembers the created sign
     * link and drops any half-entered self-signature — the two ways of
     * satisfying the DPA step are mutually exclusive.
     */
    const markDpaForwarded = useCallback((forward: WizardDpaForwardState) => {
        if (stateRef.current.phase !== 'organisation') {
            return;
        }
        setDpaForward(forward);
        setDpa(null);
    }, []);

    const dpaForwardRef = useRef(dpaForward);
    dpaForwardRef.current = dpaForward;
    const dpaConfirmedRef = useRef(dpaConfirmed);
    dpaConfirmedRef.current = dpaConfirmed;

    const submitOrganisationDpa = useCallback(
        (organisationData: OrganisationData, dpaData: DpaAcceptanceData | null) => {
            if (stateRef.current.phase !== 'organisation') {
                return;
            }
            // Without a consent act the step is only complete when the signature
            // was explicitly forwarded or already confirmed — never silently.
            if (!dpaData && !dpaForwardRef.current && !dpaConfirmedRef.current) {
                return;
            }
            setOrganisation(organisationData);
            setFieldError(null);
            setDpa(dpaData);
            setSubmitError(null);
            setState({ phase: 'account' });
        },
        [],
    );

    const goBackToOrganisation = useCallback(() => {
        if (
            stateRef.current.phase !== 'account' ||
            busyRef.current ||
            invite?.joinsExistingTenant ||
            invite?.onboardingPurpose === 'EXISTING_ACCOUNT_SETUP'
        ) {
            return;
        }
        setSubmitError(null);
        setFieldError(null);
        setState({ phase: 'organisation' });
    }, [invite]);

    const failFlow = (error: unknown, retryable: Exclude<TenantAdminOnboardingSubmitError, null>) => {
        if (error instanceof InviteLinkError) {
            setState({ phase: 'link-error', reason: error.reason });
            return;
        }
        setSubmitError(retryable);
    };

    const submitAccount = useCallback(
        async (password: string) => {
            if (stateRef.current.phase !== 'account' || busyRef.current || !invite) {
                return;
            }
            const joins = invite.joinsExistingTenant === true;
            const existingAccount = invite.onboardingPurpose === 'EXISTING_ACCOUNT_SETUP';
            if (!existingAccount && !joins && (!organisation || (!dpa && !dpaForward && !dpaConfirmed))) {
                return;
            }
            busyRef.current = true;
            setBusy(true);
            setSubmitError(null);
            setFieldError(null);
            setPasswordRejection(null);
            const { generation } = twoFactorGenerationRef.current;
            try {
                if (existingAccount) {
                    await completeExistingAccountSetup(inviteToken, password);
                    if (inviteTokenRef.current === inviteToken) {
                        setState({ phase: 'done' });
                    }
                    return;
                }
                const result = await client.registerTenantAdmin(
                    inviteToken,
                    joins
                        ? // The Träger, its organisation data and its DPA exist already.
                          { account: { password } }
                        : {
                              organisation: organisation as OrganisationData,
                              // No own consent act (forwarded or already confirmed): `accepted: false`
                              // without a signer; the server checks its own record (#723, #1065).
                              dpa: dpa ?? NO_OWN_CONSENT_DPA,
                              account: { password },
                              // Checked on load: a new-Träger invite without both is a link error.
                              reservedTenantId: invite.reservedTenantId as number,
                              tenantIdReservationToken: invite.tenantIdReservationToken as string,
                          },
                );
                setState({
                    phase: 'two-factor',
                    result: {
                        tenantId: result.tenantId ?? invitedTenantId(invite),
                        twoFactor: result.twoFactor,
                        resumed: false,
                    },
                });
            } catch (error) {
                // The link moved on while this was pending: the refusal is about another form.
                if (twoFactorGenerationRef.current.generation !== generation) return;
                if (error instanceof AccountSetupPasswordError) {
                    setPasswordRejection(error.rejection);
                } else if (error instanceof OnboardingFieldError) {
                    const refused = resolveUserSaveFieldError(error.reason, { canReassignExistingEmail: true });
                    // The subdomain sits on step 1, and only when it is shown at all.
                    if (refused?.field !== 'subdomain') {
                        setFieldError(refused);
                    } else if (SUBDOMAINS_TECHNICALLY_FINISHED) {
                        setFieldError(refused);
                        setState({ phase: 'organisation' });
                    } else {
                        setSubmitError('registration');
                    }
                } else {
                    failFlow(error, 'registration');
                }
            } finally {
                busyRef.current = false;
                setBusy(false);
            }
        },
        [client, inviteToken, invite, organisation, dpa, dpaForward, dpaConfirmed],
    );

    const sendTwoFactorEmail = useCallback(async () => {
        const { current } = stateRef;
        if (
            inviteTokenRef.current !== inviteToken ||
            current.phase !== 'two-factor' ||
            busyRef.current ||
            !current.result.twoFactor?.methods?.includes('EMAIL') ||
            !client.sendTwoFactorEmail
        ) {
            throw new Error('Email second-factor setup is not available');
        }
        const { generation } = twoFactorGenerationRef.current;
        busyRef.current = true;
        setBusy(true);
        setSubmitError(null);
        try {
            await client.sendTwoFactorEmail(inviteToken);
            if (twoFactorGenerationRef.current.generation !== generation) {
                throw new Error('The onboarding link changed during email setup');
            }
        } catch (error) {
            if (twoFactorGenerationRef.current.generation === generation) {
                failFlow(error, 'two-factor');
            }
            throw error;
        } finally {
            if (twoFactorGenerationRef.current.generation === generation) {
                busyRef.current = false;
                setBusy(false);
            }
        }
    }, [client, inviteToken]);

    const submitTwoFactorCode = useCallback(
        async (otp: string, method?: OnboardingTwoFactorMethod) => {
            const { current } = stateRef;
            if (inviteTokenRef.current !== inviteToken || current.phase !== 'two-factor' || busyRef.current) {
                return;
            }
            const { generation } = twoFactorGenerationRef.current;
            busyRef.current = true;
            setBusy(true);
            setSubmitError(null);
            try {
                if (method) {
                    await client.activateTwoFactor(inviteToken, otp, method);
                } else {
                    await client.activateTwoFactor(inviteToken, otp);
                }
                if (twoFactorGenerationRef.current.generation !== generation) return;
                setState({ phase: 'done', tenantId: current.result.tenantId });
            } catch (error) {
                if (twoFactorGenerationRef.current.generation !== generation) return;
                if (error instanceof TwoFactorCodeInvalidError) {
                    setSubmitError('two-factor-code');
                } else {
                    failFlow(error, 'two-factor');
                }
            } finally {
                if (twoFactorGenerationRef.current.generation === generation) {
                    busyRef.current = false;
                    setBusy(false);
                }
            }
        },
        [client, inviteToken],
    );

    return {
        state,
        invite,
        organisation,
        dpa,
        dpaForward,
        dpaConfirmed,
        submitError,
        fieldError,
        passwordRejection,
        busy,
        retryLoad,
        markDpaForwarded,
        submitOrganisationDpa,
        goBackToOrganisation,
        submitAccount,
        sendTwoFactorEmail,
        submitTwoFactorCode,
    };
};
