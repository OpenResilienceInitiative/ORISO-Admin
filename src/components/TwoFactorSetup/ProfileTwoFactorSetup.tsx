import { useCallback, useMemo, useState } from 'react';
import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { M3Switch } from '../M3Switch';
import { FETCH_ERRORS } from '../../api/fetchData';
import { useUserData } from '../../hooks/useUserData.hook';
import { useUserRoles } from '../../hooks/useUserRoles.hook';
import { TwoFactorType } from '../../enums/TwoFactorType';
import {
    useUserTwoFactorAuth,
    useUserTwoFactorDelete,
    useUserTwoFactorSendEmailCode,
} from '../../hooks/useUserTwoFactorAuth.hook';
import { OnboardingTwoFactorSetup, TwoFactorSetupInlineError } from './OnboardingTwoFactorSetup';
import { TwoFactorRemoveConfirm, TwoFactorRemoveError } from './TwoFactorRemoveConfirm';
import { toBase32Secret } from '../../utils/totpSecret';
import { HintText } from '../HintText';

const { Paragraph } = Typography;

export interface ProfileTwoFactorSetupProps {
    required?: boolean;
}

/**
 * Profile variant of the canonical 2FA setup (see `TwoFactorSetup.tsx`):
 * the activation switch plus the same inline setup form the public onboarding
 * uses, backed by the real user-service hooks. The legacy stepped overlay
 * wizard is gone, so mandatory setup, "Mein Account" and the invitation flow
 * look and behave alike.
 */
export const ProfileTwoFactorSetup = ({ required = false }: ProfileTwoFactorSetupProps) => {
    const { t } = useTranslation();
    const { data: userData } = useUserData();
    const { isStatisticsReader } = useUserRoles();
    const { mutate: activateTwoFactorAuth } = useUserTwoFactorAuth();
    const { mutate: deleteTwoFactorAuth } = useUserTwoFactorDelete();
    const { mutate: sendEmailActivationCode } = useUserTwoFactorSendEmailCode();
    const [setupOpen, setSetupOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<TwoFactorSetupInlineError>(null);
    const [removeOpen, setRemoveOpen] = useState(false);
    const [codeSent, setCodeSent] = useState(false);
    const [removeError, setRemoveError] = useState<TwoFactorRemoveError>(null);

    const twoFactorAuth = userData?.twoFactorAuth;
    const isEnabled = twoFactorAuth?.isEnabled === true;
    const isActive = twoFactorAuth?.isActive === true;
    const showSetup = isEnabled && !isActive && (required || setupOpen);
    // Readers enroll an authenticator app. Email enrollment changes the account address.
    const setupEmail = isStatisticsReader ? undefined : userData?.email || undefined;

    // The user service stores the raw secret; authenticators need base32.
    const appLink = useMemo(() => {
        const secretBase32 = toBase32Secret(twoFactorAuth?.secret);
        const qrCodeBase64 = twoFactorAuth?.qrCode || null;
        return secretBase32 || qrCodeBase64 ? { secretBase32, qrCodeBase64 } : null;
    }, [twoFactorAuth?.secret, twoFactorAuth?.qrCode]);

    const closeSetup = useCallback(() => {
        setSetupOpen(false);
        setError(null);
    }, []);

    const closeRemove = useCallback(() => {
        setRemoveOpen(false);
        setCodeSent(false);
        setRemoveError(null);
    }, []);

    const handleSwitchChange = useCallback(() => {
        if (!twoFactorAuth) return;
        if (!isActive) {
            // The switch opens the setup form and closes it again.
            if (setupOpen) closeSetup();
            else setSetupOpen(true);
        } else if (!required) {
            // Switching off asks for the password and a current code first (Admin#940).
            if (removeOpen) closeRemove();
            else setRemoveOpen(true);
        }
    }, [closeRemove, closeSetup, isActive, removeOpen, required, setupOpen, twoFactorAuth]);

    const remove = useCallback(
        (values: { password: string; otp: string }) => {
            setBusy(true);
            setRemoveError(null);
            deleteTwoFactorAuth(values, {
                onSuccess: (result) => {
                    setBusy(false);
                    if (result === 'code-sent') setCodeSent(true);
                    else closeRemove();
                },
                onError: (failure) => {
                    setBusy(false);
                    if (failure instanceof Error && failure.message === FETCH_ERRORS.BAD_REQUEST) {
                        setRemoveError('invalid');
                    } else {
                        setRemoveError(failure instanceof Response && failure.status === 429 ? 'locked' : 'service');
                    }
                },
            });
        },
        [closeRemove, deleteTwoFactorAuth],
    );

    const verify = useCallback(
        (twoFactorType: TwoFactorType) => (otp: string) => {
            setBusy(true);
            setError(null);
            activateTwoFactorAuth(
                { twoFactorType, otp, secret: twoFactorAuth?.secret },
                {
                    onSuccess: () => {
                        setBusy(false);
                        closeSetup();
                    },
                    onError: ({ message }) => {
                        setBusy(false);
                        setError(message === FETCH_ERRORS.BAD_REQUEST ? 'invalid-code' : 'service');
                    },
                },
            );
        },
        [activateTwoFactorAuth, closeSetup, twoFactorAuth?.secret],
    );

    const sendEmail = useCallback(
        () =>
            new Promise<void>((resolve, reject) => {
                if (!setupEmail) {
                    reject(new Error('missing email'));
                    return;
                }
                sendEmailActivationCode(setupEmail, { onSuccess: () => resolve(), onError: reject });
            }),
        [sendEmailActivationCode, setupEmail],
    );

    const switchLabel = isActive ? t('twoFactorAuth.switch.active.label') : t('twoFactorAuth.switch.deactive.label');

    return (
        <>
            {!(required && !isActive) && (
                <div className="twoFactorAuth__switch mb-m">
                    <M3Switch
                        onChange={handleSwitchChange}
                        checked={isActive || showSetup}
                        disabled={!isEnabled || (required && isActive) || busy}
                        label={switchLabel}
                    />
                    <Paragraph className="text desc">{switchLabel}</Paragraph>
                </div>
            )}
            {/* A locked switch says why (#1477). Nothing while the account is still loading. */}
            {twoFactorAuth && !isEnabled && <HintText>{t('twoFactorAuth.switch.blocked.unavailable')}</HintText>}
            {isEnabled && required && isActive && <HintText>{t('twoFactorAuth.switch.blocked.required')}</HintText>}
            {isActive && twoFactorAuth?.type && (
                <p className="desc">
                    <strong>{t('twoFactorAuth.switch.type.label')}</strong>{' '}
                    {t(`twoFactorAuth.switch.type.${twoFactorAuth.type}`)}{' '}
                    {twoFactorAuth.type === TwoFactorType.Email ? `(${userData?.email})` : ''}
                </p>
            )}
            {isActive && removeOpen && !required && (
                <TwoFactorRemoveConfirm
                    type={twoFactorAuth?.type}
                    busy={busy}
                    codeSent={codeSent}
                    error={removeError}
                    onSubmit={remove}
                    onCancel={closeRemove}
                />
            )}
            {showSetup && (
                <OnboardingTwoFactorSetup
                    appLink={appLink}
                    busy={busy}
                    error={error}
                    email={setupEmail}
                    emailDescriptionKey="twoFactorSetup.email.descriptionAccount"
                    onSendEmail={setupEmail ? sendEmail : undefined}
                    onVerifyEmail={setupEmail ? verify(TwoFactorType.Email) : undefined}
                    onVerify={verify(TwoFactorType.App)}
                    onCancel={required ? undefined : closeSetup}
                />
            )}
        </>
    );
};
