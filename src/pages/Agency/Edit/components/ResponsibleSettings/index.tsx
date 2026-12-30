import { Col, Row } from 'antd';
import BusinessCenterOutlinedIcon from '@mui/icons-material/BusinessCenterOutlined';
import { useTranslation } from 'react-i18next';
import { Card } from '../../../../../components/Card';
import { FormInputField } from '../../../../../components/FormInputField';
import { CardEditable } from '../../../../../components/CardEditable';
import { HintText } from '../../../../../components/HintText';
import { AgencyData } from '../../../../../types/agency';
import { emailRules, postcodeRules, trimEmail } from '../../../../../utils/formatRules';
import styles from './styles.module.scss';

interface ResponsibleSettingsProps {
    initialValues?: Record<string, unknown> & { dataProtection?: Partial<AgencyData['dataProtection']> };
    onSave?: <T>(formData: T, options?: { onError?: () => void }) => void;
}

const ResponsibleSettingsFields = ({
    storedEmail,
    storedPostcode,
}: {
    storedEmail?: string;
    storedPostcode?: string;
}) => {
    const [t] = useTranslation();

    return (
        <>
            <HintText className={styles.intro}>{t('agency.edit.settings.legal.responsible.text')}</HintText>
            <Row gutter={[20, 10]}>
                <Col xs={24}>
                    <FormInputField
                        name={['dataProtection', 'agencyDataProtectionResponsibleContact', 'nameAndLegalForm']}
                        labelKey="agency.edit.settings.legal.responsible.identifier"
                        placeholderKey="agency.edit.settings.legal.responsible.identifier"
                        required
                    />
                </Col>
                <Col xs={14}>
                    <FormInputField
                        name={['dataProtection', 'agencyDataProtectionResponsibleContact', 'postcode']}
                        labelKey="agency.edit.settings.legal.responsible.postcode"
                        placeholderKey="agency.edit.settings.legal.responsible.postcode"
                        required
                        maxLength={5}
                        rules={postcodeRules(t, { stored: storedPostcode })}
                    />
                </Col>
                <Col xs={10}>
                    <FormInputField
                        name={['dataProtection', 'agencyDataProtectionResponsibleContact', 'city']}
                        labelKey="agency.edit.settings.legal.responsible.city"
                        placeholderKey="agency.edit.settings.legal.responsible.city"
                        required
                        maxLength={100}
                    />
                </Col>
                <Col xs={14}>
                    <FormInputField
                        name={['dataProtection', 'agencyDataProtectionResponsibleContact', 'phoneNumber']}
                        labelKey="agency.edit.settings.legal.responsible.phone"
                        placeholderKey="agency.edit.settings.legal.responsible.phone"
                        required
                        maxLength={100}
                    />
                </Col>
                <Col xs={10}>
                    <FormInputField
                        name={['dataProtection', 'agencyDataProtectionResponsibleContact', 'email']}
                        labelKey="agency.edit.settings.legal.responsible.email"
                        placeholderKey="agency.edit.settings.legal.responsible.email"
                        required
                        maxLength={100}
                        normalize={trimEmail}
                        rules={emailRules(t, { stored: storedEmail })}
                    />
                </Col>
            </Row>
        </>
    );
};

export const ResponsibleSettings = ({ initialValues, onSave }: ResponsibleSettingsProps) => {
    const storedEmail = initialValues?.dataProtection?.agencyDataProtectionResponsibleContact?.email;
    const storedPostcode = initialValues?.dataProtection?.agencyDataProtectionResponsibleContact?.postcode;
    if (onSave) {
        return (
            <CardEditable
                allowUnsavedChanges
                initialValues={initialValues}
                titleKey="agency.edit.settings.legal.responsible.title"
                headerIcon={<BusinessCenterOutlinedIcon />}
                variant="dialog"
                editButtonPlacement="footer"
                onSave={onSave}
            >
                <ResponsibleSettingsFields storedEmail={storedEmail} storedPostcode={storedPostcode} />
            </CardEditable>
        );
    }

    return (
        <Card
            titleKey="agency.edit.settings.legal.responsible.title"
            headerIcon={<BusinessCenterOutlinedIcon />}
            variant="dialog"
        >
            <ResponsibleSettingsFields storedEmail={storedEmail} storedPostcode={storedPostcode} />
        </Card>
    );
};
