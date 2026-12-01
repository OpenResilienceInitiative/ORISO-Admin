import { useTranslation } from 'react-i18next';
import TranslateOutlinedIcon from '@mui/icons-material/TranslateOutlined';
import { CardEditable } from '../../../../CardEditable';
import { TilePicture } from '../../../../TileFill';
import { MuiRadioGroupField } from '../../../../mui/MuiRadioGroupField';
import { Notify } from '../../../../Notify';
import { useTenantAppearanceFormData } from '../../../../../hooks/useTenantAppearanceFormData';
import conversationPicture from '../../../../../resources/img/tile-help/conversation.webp';
import styles from './styles.module.scss';

export const TypeOfLanguage = ({ tenantId, readOnly = false }: { tenantId: string; readOnly?: boolean }) => {
    const { t } = useTranslation();
    const { data, isLoading, isError, mutate } = useTenantAppearanceFormData(tenantId, { readStoredSettings: true });

    return (
        <CardEditable
            key={`type-of-language-${tenantId}-${readOnly}`}
            allowEdit={!readOnly && !isError}
            readOnlyAccess={readOnly}
            className={styles.card}
            isLoading={isLoading}
            initialValues={{ ...data }}
            titleKey="tenants.typeOfLanguage.title"
            onSave={mutate}
            variant="dialog"
            editButtonPlacement="footer"
            headerIcon={<TranslateOutlinedIcon />}
            picture={<TilePicture src={conversationPicture} />}
        >
            {isError ? (
                <Notify
                    quietText={t('notify.tile.notLoaded')}
                    title={t('tenants.typeOfLanguage.title')}
                    severity="error"
                    causeKey={`type-of-language:load:${tenantId}`}
                    retry
                >
                    {t('notify.tile.notLoaded')}
                </Notify>
            ) : (
                <MuiRadioGroupField
                    labelKey="tenants.typeOfLanguage.radio.description"
                    name={['settings', 'extendedSettings', 'languageFormal']}
                    vertical
                    className={styles.radio}
                >
                    <MuiRadioGroupField.Radio value>
                        {t('tenants.typeOfLanguage.radio.formal')}
                    </MuiRadioGroupField.Radio>
                    <MuiRadioGroupField.Radio value={false}>
                        {t('tenants.typeOfLanguage.radio.informal')}
                    </MuiRadioGroupField.Radio>
                </MuiRadioGroupField>
            )}
        </CardEditable>
    );
};
