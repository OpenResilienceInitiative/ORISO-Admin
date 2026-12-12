import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import TextField from '@mui/material/TextField';
import { useTranslation } from 'react-i18next';
import { OrisoMuiThemeProvider } from '../../../theme/OrisoMuiThemeProvider';
import { isValidEmail } from '../../../pages/Links/inviteRules';
import { passwordErrorKey } from '../../../utils/consultantCredentialRules';
import { M3Button } from '../../M3Button';
import styles from './tourPreview.module.scss';

const copy = 'productTour.preview.adminPractice';
const emptyDraft = { firstName: '', lastName: '', email: '', username: '', password: '' };
const exampleDraft = {
    firstName: 'Alex',
    lastName: 'Beispiel',
    email: 'alex.beispiel@example.invalid',
    username: 'alex-beispiel',
    password: 'Training-Example27!',
};

const contactFields = ['firstName', 'lastName', 'email'] as const;
const allFields = [...contactFields, 'username', 'password'] as const;
const inputTypes = { email: 'email', password: 'password' } as const;
type Mode = 'create' | 'invite';
type Stage = 'form' | 'review' | 'result';

type TenantAdminPracticeProps = { mode: Mode; onSkip?: () => void };

/** A rehearsal with no service clients. The draft stays mounted only inside the example dialog. */
export const TenantAdminPractice = ({ mode, onSkip }: TenantAdminPracticeProps) => {
    const { t } = useTranslation();
    const uid = useId();
    const [stage, setStage] = useState<Stage>('form');
    const [draft, setDraft] = useState(emptyDraft);
    const heading = useRef<HTMLHeadingElement>(null);
    const firstField = useRef<HTMLInputElement>(null);
    const hasReviewed = useRef(false);
    const isCreate = mode === 'create';
    const fields = isCreate ? allFields : contactFields;
    const email = draft.email.trim();
    const name = `${draft.firstName.trim()} ${draft.lastName.trim()}`;
    const emailError = email && !isValidEmail(email) ? t(`${copy}.emailError`) : '';
    const passwordError = isCreate && draft.password ? passwordErrorKey(draft.password) : null;
    const errors = { email: emailError, password: passwordError ? t(`${copy}.passwordInvalid`) : '' };
    const canReview = Boolean(
        draft.firstName.trim() && draft.lastName.trim() && email && !emailError && !passwordError,
    );

    useEffect(() => {
        if (stage !== 'form') {
            hasReviewed.current = true;
            heading.current?.focus();
        } else if (hasReviewed.current) {
            firstField.current?.focus();
        }
    }, [stage]);

    const review = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (canReview) setStage('review');
    };

    const skip = onSkip && (
        <M3Button variant="text" onClick={onSkip}>
            {t(`${copy}.skip`)}
        </M3Button>
    );

    if (stage === 'form') {
        return (
            <OrisoMuiThemeProvider>
                <form
                    className={styles.stack}
                    onSubmit={review}
                    autoComplete="off"
                    data-testid="tenant-admin-practice-form"
                >
                    <div className={styles.actions}>
                        <M3Button variant="tonal" onClick={() => setDraft(exampleDraft)}>
                            {t(`${copy}.fillExample`)}
                        </M3Button>
                    </div>
                    {fields.map((field) => {
                        const typedField = field === 'email' || field === 'password';
                        const error = typedField ? errors[field] : '';
                        const optionalCredential = field === 'username' || field === 'password';
                        return (
                            <TextField
                                key={field}
                                id={`${uid}-${field}`}
                                label={t(`${copy}.${field}`)}
                                type={typedField ? inputTypes[field] : 'text'}
                                value={draft[field]}
                                onChange={(event) => setDraft({ ...draft, [field]: event.target.value })}
                                inputRef={field === 'firstName' ? firstField : undefined}
                                required={!optionalCredential}
                                autoComplete={field === 'password' ? 'new-password' : 'off'}
                                error={Boolean(error)}
                                helperText={error || (optionalCredential ? t(`${copy}.${field}Hint`) : undefined)}
                                size="small"
                                fullWidth
                            />
                        );
                    })}
                    <div className={styles.actions}>
                        <M3Button type="submit" variant="filled" disabled={!canReview}>
                            {t(`${copy}.review`)}
                        </M3Button>
                        {skip}
                    </div>
                </form>
            </OrisoMuiThemeProvider>
        );
    }

    const result = stage === 'result';
    return (
        <div
            className={styles.stack}
            data-testid={result ? 'tenant-admin-practice-result' : 'tenant-admin-practice-preview'}
        >
            <h3 ref={heading} tabIndex={-1} className={styles.practiceHeading}>
                {t(result ? `${copy}.${mode}Result` : `${copy}.review`)}
            </h3>
            <dl className={styles.practiceDetails}>
                <dt>{t(`${copy}.name`)}</dt>
                <dd>{name}</dd>
                <dt>{t(`${copy}.email`)}</dt>
                <dd>{email}</dd>
                {isCreate && (
                    <>
                        <dt>{t(`${copy}.username`)}</dt>
                        <dd>{draft.username.trim() || t(`${copy}.generatedUsername`)}</dd>
                    </>
                )}
            </dl>
            {!result && !isCreate && (
                <div className={styles.consent}>
                    <h4 className={styles.practiceHeading}>{t(`${copy}.mailPreview`)}</h4>
                    <p>
                        <strong>{t(`${copy}.mailSubject`)}</strong>
                    </p>
                    <p>{t(`${copy}.mailBody`, { name })}</p>
                </div>
            )}
            {result && <p className={styles.note}>{t(`${copy}.${mode}Status`)}</p>}
            <div className={styles.actions}>
                <M3Button variant="outlined" onClick={() => setStage(result ? 'review' : 'form')}>
                    {t(`${copy}.back`)}
                </M3Button>
                {!result && (
                    <M3Button variant="filled" onClick={() => setStage('result')}>
                        {t(`${copy}.${mode}`)}
                    </M3Button>
                )}
                {!result && skip}
            </div>
        </div>
    );
};
