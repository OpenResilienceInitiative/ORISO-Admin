import { Col, Row } from 'antd';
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
        onError: () => {
            snackbar.error({ message: t('profile.passwordChange.error') });
        },
    });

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
            onSave={(data, opts) => updateData(data as any, opts)}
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
                                    placeholderKey="profile.passwordChange.form.currentPassword"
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
                                    placeholderKey="profile.passwordChange.form.newPassword"
                                    required
                                    rules={[requiredPasswordChars]}
                                />
                            </Col>
                            <Col span={12} sm={6}>
                                <FormInputPasswordField
                                    name="passwordConfirmation"
                                    placeholderKey="profile.passwordChange.form.passwordConfirmation"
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
