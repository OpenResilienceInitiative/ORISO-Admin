import { useMemo } from 'react';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import Refresh from '@mui/icons-material/Refresh';
import { useTranslation } from 'react-i18next';
import {
    createHttpTenantAdminOnboardingClient,
    TenantAdminOnboardingClient,
} from '../../api/tenantOnboarding/tenantOnboarding';
import { createHttpDpaForwardClient, DpaForwardClient } from '../../api/tenantOnboarding/dpaForward';
import { M3Button } from '../../components/M3Button';
import { OnboardingSheet as Sheet } from './OnboardingSheet';
import { useTenantAdminOnboardingFlow } from './useTenantAdminOnboardingFlow';
import { LinkErrorState } from './LinkErrorState';
import { DoneStep } from './DoneStep';
import { OrganisationDpaStep } from './OrganisationDpaStep';
import { AccountStep } from './AccountStep';
import { TwoFactorStep } from './TwoFactorStep';
import type { OnboardingFlowProps } from '../../components/OnboardingDesign/OnboardingFlow';
import styles from './styles.module.scss';
import { HintText } from '../../components/HintText';

interface TenantAdminOnboardingProps {
    inviteToken: string;
    /**
     * Backend seam — defaults to the real public UserService client
     * ({@link createHttpTenantAdminOnboardingClient}); tests and Storybook
     * inject the stub here.
     */
    client?: TenantAdminOnboardingClient;
    /**
     * Seam for the DPA forward endpoints (#723) — defaults to the real public
     * client; tests and Storybook inject the stub.
     */
    forwardClient?: DpaForwardClient;
}

const STEP_ORDER = { organisation: 1, account: 2, 'two-factor': 3 } as const;
const JOIN_STEP_ORDER = { account: 1, 'two-factor': 2 } as const;

/**
 * Public tenant-admin onboarding flow (TEN-INV U8, #571): the invite link
 * reserved a tenant ID; this flow collects organisation data + the DPA/AVV
 * confirmation, creates the account + the INACTIVE tenant (consuming the
 * reservation atomically) and finishes with the mandatory 2FA setup.
 */
export const TenantAdminOnboarding = ({ inviteToken, client, forwardClient }: TenantAdminOnboardingProps) => {
    const { t } = useTranslation();
    const resolvedClient = useMemo(() => client ?? createHttpTenantAdminOnboardingClient(), [client]);
    const resolvedForwardClient = useMemo(() => forwardClient ?? createHttpDpaForwardClient(), [forwardClient]);
    const {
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
        submitTwoFactorCode,
        sendTwoFactorEmail,
    } = useTenantAdminOnboardingFlow(inviteToken, resolvedClient);

    if (state.phase === 'loading') {
        return (
            <Sheet>
                <div className={styles.loading} role="status" aria-label={t('tenantOnboarding.loading')}>
                    <CircularProgress />
                </div>
            </Sheet>
        );
    }

    if (state.phase === 'load-error') {
        // Transient resolve failure (#569 hardening): NOT a dead link — offer
        // a retry instead of the terminal error states.
        return (
            <Sheet>
                <div data-testid="onboarding-load-error">
                    <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 3 }}>
                        {t('tenantOnboarding.loadError.title')}
                    </Typography>
                    <HintText tone="error" role="alert" style={{ marginBottom: 24 }}>
                        {t('tenantOnboarding.loadError.description')}
                    </HintText>
                    <M3Button variant="filled" icon={<Refresh fontSize="small" />} onClick={retryLoad}>
                        {t('tenantOnboarding.loadError.retry')}
                    </M3Button>
                </div>
            </Sheet>
        );
    }

    if (state.phase === 'link-error') {
        return (
            <Sheet>
                <LinkErrorState reason={state.reason} />
            </Sheet>
        );
    }

    const joins = invite?.joinsExistingTenant === true;
    const existingAccountSetup = invite?.onboardingPurpose === 'EXISTING_ACCOUNT_SETUP';
    const invitationTitleKey = joins ? 'tenantOnboarding.join.title' : 'tenantOnboarding.title';
    const titleKey = existingAccountSetup ? 'accountSetup.title' : invitationTitleKey;

    if (state.phase === 'done') {
        return (
            <Sheet>
                <DoneStep
                    tenantId={state.tenantId}
                    forwarded={dpaForward !== null}
                    joinedExisting={joins}
                    existingAccountSetup={existingAccountSetup}
                />
            </Sheet>
        );
    }

    // Joining an existing Träger is two steps: account and 2FA.
    const step = joins ? JOIN_STEP_ORDER[state.phase as keyof typeof JOIN_STEP_ORDER] : STEP_ORDER[state.phase];

    // The account step carries its own header (#1273): the flow indicator for the
    // multi-step invites, the lead graphic for the single-step account setup.
    const accountStepOwnsHeader = state.phase === 'account';
    const total = joins ? 2 : 3;
    const accountEtaMinutes = joins ? 2 : 3;
    const accountFlow: OnboardingFlowProps | undefined =
        existingAccountSetup || state.phase !== 'account'
            ? undefined
            : {
                  steps: [
                      ...(joins ? [] : [{ label: t('onboarding.flow.organisation'), state: 'done' as const }]),
                      { label: t('onboarding.flow.account'), state: 'current' as const },
                      { label: t('onboarding.flow.twoFactor'), state: 'upcoming' as const },
                  ],
                  eta: t('onboarding.flow.eta', { minutes: accountEtaMinutes }),
                  summary: t('onboarding.flow.summary', {
                      current: step,
                      total,
                      label: t('onboarding.flow.account'),
                      minutes: accountEtaMinutes,
                  }),
              };

    return (
        <Sheet>
            {!accountStepOwnsHeader && (
                <>
                    <Typography variant="h4" component="h1" sx={{ fontWeight: 700, mb: 1 }}>
                        {t(titleKey)}
                    </Typography>
                    {!existingAccountSetup && (
                        <Typography color="text.secondary" sx={{ mb: 3 }}>
                            {t('tenantOnboarding.stepIndicator', { current: step, total })}
                        </Typography>
                    )}
                </>
            )}
            {state.phase === 'organisation' && invite && (
                <OrganisationDpaStep
                    invite={invite}
                    initialOrganisation={organisation}
                    initialDpa={dpa}
                    forward={dpaForward}
                    confirmed={dpaConfirmed}
                    inviteToken={inviteToken}
                    forwardClient={resolvedForwardClient}
                    onForwarded={markDpaForwarded}
                    subdomainError={fieldError?.field === 'subdomain' ? t(fieldError.messageKey) : undefined}
                    onSubmit={submitOrganisationDpa}
                />
            )}
            {state.phase === 'account' && invite && (
                <AccountStep
                    invite={invite}
                    busy={busy}
                    showRegistrationError={submitError === 'registration'}
                    passwordRejection={passwordRejection}
                    fieldError={fieldError}
                    existingAccountSetup={existingAccountSetup}
                    flow={accountFlow}
                    onBack={joins || existingAccountSetup ? undefined : goBackToOrganisation}
                    onSubmit={submitAccount}
                />
            )}
            {state.phase === 'two-factor' && (
                <TwoFactorStep
                    result={state.result}
                    busy={busy}
                    showCodeError={submitError === 'two-factor-code'}
                    showServiceError={submitError === 'two-factor'}
                    email={invite?.recipientEmail}
                    onSendEmail={resolvedClient.sendTwoFactorEmail ? sendTwoFactorEmail : undefined}
                    onSubmit={submitTwoFactorCode}
                />
            )}
        </Sheet>
    );
};
