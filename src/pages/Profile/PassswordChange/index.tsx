import { Col, FormInstance, Row } from 'antd';
import { RuleRender } from 'antd/es/form';
import { useTranslation } from 'react-i18next';
import { snackbar } from '../../../components/Snackbar';
import { CardEditable } from '../../../components/CardEditable';
import { FormInputPasswordField } from '../../../components/FormInputPasswordField';
import { useUpdateUserPassword } from '../../../hooks/useUpdateUserPassword.hook';
import { useUserRoles } from '../../../hooks/useUserRoles.hook';
import { TilePicture } from '../../../components/TileFill';
import recoveryPicture from '../../../resources/img/tile-help/recovery.webp';
import { ReactComponent as LockIcon } from '../../../resources/img/svg/lock.svg';
import { validatePasswordCriteria } from '../../../utils/validateInputValue';
import { PasswordChangeCounsellorNotice } from './PasswordChangeCounsellorNotice';
import { showServerFieldError } from '../../../utils/showServerFieldError';
import styles from './styles.module.scss';

export const PasswordChange = () => {
    const { t } = useTranslation();
    const { isCounsellor } = useUserRoles();
    const { mutate: updateData } = useUpdateUserPassword({
        onSuccess: () => {
            snackbar.success({
                message: t('profile.passwordChange.success'),
                description: isCounsellor ? t('profile.passwordChange.success.counsellor') : undefined,
            });
        },
    });

    /** 400 = the current password is wrong (the new one is checked here first), 409 = nothing changed. */
    const showFailure = (cause: unknown, form?: FormInstance) => {
        const status = cause instanceof Response ? cause.status : undefined;
        let refusal: { field: string; message: string } | undefined;
        if (status === 400) {
            refusal = { field: 'oldPassword', message: t('profile.passwordChange.error') };
        } else if (status === 409) {
            refusal = { field: 'newPassword', message: t('profile.passwordChange.error.sameAsCurrent') };
        }
        if (!refusal) {
            snackbar.error({ message: t('profile.passwordChange.error.unavailable') });
        } else if (!form || !showServerFieldError(form, refusal.field, refusal.message, t)) {
            snackbar.error({ message: refusal.message });
        }
    };

    const requiredPasswordChars: RuleRender = () => ({
        validator(_, value) {
            if (value && validatePasswordCriteria(value)) {
                return Promise.resolve();
            }
            return Promise.reject(new Error(t('profile.passwordChange.error.passwordInsecure')));
        },
    });

    const passwordConfirmationRule: RuleRender = ({ getFieldValue }) => ({
        validator(_, value) {
            if (!value || getFieldValue('newPassword') === value) {
                return Promise.resolve();
            }
            return Promise.reject(new Error(t('profile.passwordChange.error.passwordsNotMatch')));
        },
    });

    return (
        <CardEditable
            titleKey="profile.passwordChange.title"
            headerIcon={<LockIcon />}
            picture={<TilePicture src={recoveryPicture} />}
            subTitleKey="profile.passwordChange.info"
            saveKey="profile.passwordChange.save"
            onSave={(data, opts) =>
                updateData(data as any, {
                    onError: (error) => {
                        // Reopen the tile first, then mark the field in it.
                        opts?.onError?.(error);
                        // The reopened fields have to be mounted before they can hold an error.
                        setTimeout(() => showFailure(error, opts?.form));
                    },
                })
            }
            editButton={<span className={styles.editButton}>{t('profile.passwordChange.editButton')}</span>}
            // The visible word is the button's name too, so a screen reader and a voice user say the same.
            editLabelKey="profile.passwordChange.editButton"
        >
            {({ editing }) =>
                editing && (
                    <>
                        {isCounsellor && <PasswordChangeCounsellorNotice />}
                        <Row gutter={[16, 16]}>
                            <Col span={12} sm={6}>
                                <FormInputPasswordField
                                    name="oldPassword"
                                    labelKey="profile.passwordChange.form.currentPassword"
                                    required
                                />
                            </Col>
                        </Row>

                        <p className={styles.passwordRequirementsInfo}>
                            <strong>{t('profile.passwordChange.passwordRequirementsInfo')}</strong>
                        </p>
                        <ul className={styles.passwordRequirementsList}>
                            <li>{t('profile.passwordChange.passwordRequirementsInfo.step1')}</li>
                            <li>{t('profile.passwordChange.passwordRequirementsInfo.step2')}</li>
                            <li>{t('profile.passwordChange.passwordRequirementsInfo.step3')}</li>
                            <li>{t('profile.passwordChange.passwordRequirementsInfo.step4')}</li>
                        </ul>

                        <Row gutter={[16, 16]}>
                            <Col span={12} sm={6}>
                                <FormInputPasswordField
                                    name="newPassword"
                                    labelKey="profile.passwordChange.form.newPassword"
                                    required
                                    rules={[requiredPasswordChars]}
                                />
                            </Col>
                            <Col span={12} sm={6}>
                                <FormInputPasswordField
                                    name="passwordConfirmation"
                                    labelKey="profile.passwordChange.form.passwordConfirmation"
                                    required
                                    dependencies={['newPassword']}
                                    rules={[passwordConfirmationRule]}
                                />
                            </Col>
                        </Row>
                    </>
                )
            }
        </CardEditable>
    );
};
