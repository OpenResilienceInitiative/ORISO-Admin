import { useTranslation } from 'react-i18next';
import { snackbar } from '../../../components/Snackbar';
import { CardEditable } from '../../../components/CardEditable';
import { FormInputField } from '../../../components/FormInputField';
import { useUpdateUserData } from '../../../hooks/useUpdateUserData.hook';
import { useUserData } from '../../../hooks/useUserData.hook';
import { emailRules, trimEmail } from '../../../utils/formatRules';
import { CounselorData } from '../../../types/counselor';
import { reportSaveFailure } from '../../../utils/saveFailure';
import { showServerFieldError } from '../../../utils/showServerFieldError';
import { TilePicture } from '../../../components/TileFill';
import masterDataPicture from '../../../resources/img/tile-help/master-data.webp';
import { ReactComponent as PersonIcon } from '../../../resources/img/svg/person.svg';

export const PrivateData = () => {
    const { t } = useTranslation();
    const { data, isLoading } = useUserData();
    const { mutate: updateData } = useUpdateUserData({
        onSuccess: () => {
            snackbar.success({ message: t('profile.privateData.success') });
        },
    });

    return (
        <CardEditable
            isLoading={isLoading}
            titleKey="profile.privateData.title"
            headerIcon={<PersonIcon />}
            picture={<TilePicture src={masterDataPicture} />}
            initialValues={{ ...data, firstname: data?.firstName, lastname: data?.lastName }}
            onSave={(values, options) =>
                // SAFETY: `values` are the fields this card registers (names and e-mail), all user data.
                updateData(values as Partial<CounselorData>, {
                    // `CardEditable` reopens the card with the typed values; this says why.
                    onError: (error) => {
                        options?.onError?.(error);
                        // The only value on this card that can collide with another account.
                        if (!(error instanceof Response && error.status === 409)) {
                            reportSaveFailure(error);
                            return;
                        }
                        const message = t('message.error.EMAIL_NOT_AVAILABLE');
                        // The reopened field has to be mounted before it can hold an error.
                        setTimeout(() => {
                            if (!options?.form || !showServerFieldError(options.form, 'email', message, t)) {
                                reportSaveFailure(error, 'message.error.EMAIL_NOT_AVAILABLE');
                            }
                        });
                    },
                })
            }
        >
            <FormInputField name="firstname" labelKey="firstname" placeholderKey="placeholder.firstname" required />
            <FormInputField name="lastname" labelKey="lastname" placeholderKey="placeholder.lastname" required />
            <FormInputField
                name="email"
                labelKey="email"
                placeholderKey="placeholder.email"
                required
                normalize={trimEmail}
                rules={emailRules(t, { stored: data?.email })}
            />
        </CardEditable>
    );
};
