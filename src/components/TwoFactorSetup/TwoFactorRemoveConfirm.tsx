import { FormEvent, useState } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import { useTranslation } from 'react-i18next';
import { M3Button } from '../M3Button';
import { Notify } from '../Notify';
import { OTP_LENGTH } from './twoFactorSetupFlow';
import { TwoFactorType } from '../../enums/TwoFactorType';
import styles from './styles.module.scss';

export type TwoFactorRemoveError = 'invalid' | 'locked' | 'service' | null;

export interface TwoFactorRemoveConfirmProps {
    type?: TwoFactorType;
    busy: boolean;
    /** E-mail factor only: the user service has sent a code to the address. */
    codeSent: boolean;
    error: TwoFactorRemoveError;
    onSubmit: (values: { password: string; otp: string }) => void;
    onCancel: () => void;
}

const isOtp = (value: string) => value.length === OTP_LENGTH && /^\d+$/.test(value);

/**
 * Asks for the password and a current code before the second factor is switched off, so a
 * signed-in session alone cannot remove it (Admin#940). An e-mail factor first sends a code.
 */
export const TwoFactorRemoveConfirm = ({
    type,
    busy,
    codeSent,
    error,
    onSubmit,
    onCancel,
}: TwoFactorRemoveConfirmProps) => {
    const { t } = useTranslation();
    const [password, setPassword] = useState('');
    const [otp, setOtp] = useState('');
    const [checked, setChecked] = useState(false);
    const askCode = type !== TwoFactorType.Email || codeSent;
    const passwordError = checked && !password ? t('twoFactorRemove.password.required') : undefined;
    const code = otp.trim();
    const otpProblem = () => {
        if (!checked || !askCode) return undefined;
        if (!code) return t('twoFactorSetup.otp.required');
        return isOtp(code) ? undefined : t('twoFactorSetup.otp.format');
    };
    const otpError = otpProblem();

    const submit = (event: FormEvent) => {
        event.preventDefault();
        setChecked(true);
        if (busy || !password || (askCode && !isOtp(code))) return;
        onSubmit({ password, otp: askCode ? code : '' });
    };

    return (
        <Box component="form" noValidate onSubmit={submit}>
            <Typography sx={{ mb: 2 }} color="text.secondary">
                {t(
                    type === TwoFactorType.Email
                        ? 'twoFactorRemove.description.email'
                        : 'twoFactorRemove.description.app',
                )}
            </Typography>
            <div className={styles.fieldStack}>
                <TextField
                    id="two-factor-remove-password"
                    type="password"
                    label={t('twoFactorRemove.password.label')}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    error={Boolean(passwordError)}
                    helperText={passwordError}
                    disabled={busy}
                    fullWidth
                />
                {askCode && (
                    <TextField
                        id="two-factor-remove-otp"
                        label={t('twoFactorSetup.otp.label')}
                        autoComplete="one-time-code"
                        value={otp}
                        onChange={(event) => setOtp(event.target.value)}
                        error={Boolean(otpError)}
                        helperText={otpError}
                        disabled={busy}
                        fullWidth
                        slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: OTP_LENGTH } }}
                    />
                )}
            </div>
            {codeSent && (
                <Typography component="output" sx={{ display: 'block', mt: 2 }}>
                    {t('twoFactorSetup.email.sent')}
                </Typography>
            )}
            {error && (
                <Notify title={t('notify.title.twoFactor')} severity="error">
                    {t(`twoFactorRemove.error.${error}`)}
                </Notify>
            )}
            <div className={styles.actions}>
                <M3Button
                    type="submit"
                    variant="filled"
                    block
                    disabled={busy}
                    icon={busy ? <CircularProgress size={18} color="inherit" /> : undefined}
                >
                    {t(askCode ? 'twoFactorRemove.submit' : 'twoFactorRemove.sendCode')}
                </M3Button>
            </div>
            <div className={styles.actions}>
                <M3Button type="button" variant="text" block disabled={busy} onClick={onCancel}>
                    {t('twoFactorSetup.cancel')}
                </M3Button>
            </div>
        </Box>
    );
};
