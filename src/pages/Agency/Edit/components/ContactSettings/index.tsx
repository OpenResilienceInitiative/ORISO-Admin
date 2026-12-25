import { Col, Form, FormInstance, Row } from 'antd';
import { useTranslation } from 'react-i18next';
import PrivacyTipOutlinedIcon from '@mui/icons-material/PrivacyTipOutlined';
import { useMemo } from 'react';
import { Card } from '../../../../../components/Card';
import { FormInputField } from '../../../../../components/FormInputField';
import { MuiRadioGroupField } from '../../../../../components/mui/MuiRadioGroupField';
import { CardEditable } from '../../../../../components/CardEditable';
import { HintText } from '../../../../../components/HintText';
import { emailRules, postcodeRules, trimEmail } from '../../../../../utils/formatRules';
import { AgencyData } from '../../../../../types/agency';
import { TenantDataProtectionOfficer } from '../../../../../types/tenant';
import { formatDpo, hasOwnAgencyDpo } from '../../../../../utils/dataProtectionOfficer';
import ownStyles from './styles.module.scss';

interface ContactSettingsProps {
    initialValues?: Record<string, unknown>;
    onSave?: <T>(formData: T, options?: { onError?: () => void }) => void;
    type?: any;
    /** The Träger's DPO, shown as inherited while the Beratungsstelle names none (Admin#1067). */
    traegerDpo?: TenantDataProtectionOfficer | null;
}

const InheritedDpoHint = ({ value }: { value: string }) => {
    const { t } = useTranslation();
    return (
        <p className={ownStyles.inheritedDpo} data-testid="agency-inherited-dpo">
            <span className={ownStyles.inheritedDpoLabel}>
                {t('placeholderTemplate.token.datenschutzbeauftragte')}:
            </span>{' '}
            {value}{' '}
            <span className={ownStyles.inheritedDpoChip}>{t('agency.edit.settings.legal.contact.inheritedDpo')}</span>
        </p>
    );
};

const ContactSettingsFields = ({
    form,
    type,
    initialDataProtection,
    traegerDpo,
}: {
    form?: FormInstance;
    type?: any;
    initialDataProtection?: Partial<AgencyData['dataProtection']>;
    traegerDpo?: TenantDataProtectionOfficer | null;
}) => {
    const { t } = useTranslation();
    const watchedDataProtection = Form.useWatch('dataProtection', form);
    const inheritedDpo = !hasOwnAgencyDpo(watchedDataProtection ?? initialDataProtection)
        ? formatDpo(traegerDpo)
        : undefined;
    const watchedType = Form.useWatch(['dataProtection', 'dataProtectionResponsibleEntity'], form);
    const finalType = watchedType || type;
    const contactKey = useMemo(() => {
        if (!finalType || finalType === 'AGENCY_RESPONSIBLE') {
            return null;
        }
        return finalType === 'DATA_PROTECTION_OFFICER'
            ? 'dataProtectionOfficerContact'
            : 'alternativeDataProtectionRepresentativeContact';
    }, [finalType]);

    return (
        <>
            <HintText className={ownStyles.intro}>{t('agency.edit.settings.legal.contact.text')}</HintText>
            {inheritedDpo && <InheritedDpoHint value={inheritedDpo} />}

            <MuiRadioGroupField
                required
                className={ownStyles.radioGroupSpaced}
                vertical
                name={['dataProtection', 'dataProtectionResponsibleEntity']}
                labelKey="agency.edit.settings.legal.contact.type.title"
            >
                <MuiRadioGroupField.Radio value="DATA_PROTECTION_OFFICER">
                    {t('agency.edit.settings.legal.contact.type.data_protection_officer')}
                </MuiRadioGroupField.Radio>
                <MuiRadioGroupField.Radio value="ALTERNATIVE_REPRESENTATIVE">
                    {t('agency.edit.settings.legal.contact.type.alternative_representative')}
                </MuiRadioGroupField.Radio>
                <MuiRadioGroupField.Radio value="AGENCY_RESPONSIBLE">
                    {t('agency.edit.settings.legal.contact.type.agency_responsible')}
                </MuiRadioGroupField.Radio>
            </MuiRadioGroupField>

            {contactKey && (
                <Row gutter={[20, 10]}>
                    <Col xs={24}>
                        <FormInputField
                            name={['dataProtection', contactKey, 'nameAndLegalForm']}
                            labelKey="agency.edit.settings.legal.contact.name"
                            placeholderKey="agency.edit.settings.legal.contact.name"
                            required
                        />
                    </Col>
                    <Col xs={14}>
                        <FormInputField
                            name={['dataProtection', contactKey, 'postcode']}
                            labelKey="agency.edit.settings.legal.contact.postcode"
                            placeholderKey="agency.edit.settings.legal.contact.postcode"
                            required
                            maxLength={5}
                            rules={postcodeRules(t, { stored: initialDataProtection?.[contactKey]?.postcode })}
                        />
                    </Col>
                    <Col xs={10}>
                        <FormInputField
                            name={['dataProtection', contactKey, 'city']}
                            labelKey="agency.edit.settings.legal.contact.city"
                            placeholderKey="agency.edit.settings.legal.contact.city"
                            required
                            maxLength={100}
                        />
                    </Col>
                    <Col xs={14}>
                        <FormInputField
                            name={['dataProtection', contactKey, 'phoneNumber']}
                            labelKey="agency.edit.settings.legal.contact.phone"
                            placeholderKey="agency.edit.settings.legal.contact.phone"
                            required
                            maxLength={100}
                        />
                    </Col>
                    <Col xs={10}>
                        <FormInputField
                            name={['dataProtection', contactKey, 'email']}
                            labelKey="agency.edit.settings.legal.contact.email"
                            placeholderKey="agency.edit.settings.legal.contact.email"
                            required
                            maxLength={100}
                            normalize={trimEmail}
                            rules={emailRules(t, {
                                stored: initialDataProtection?.[contactKey]?.email,
                            })}
                        />
                    </Col>
                </Row>
            )}
        </>
    );
};

export const ContactSettings = ({ initialValues, onSave, type, traegerDpo }: ContactSettingsProps) => {
    const initialDataProtection = initialValues?.dataProtection as Partial<AgencyData['dataProtection']>;
    if (onSave) {
        return (
            <CardEditable
                allowUnsavedChanges
                initialValues={initialValues}
                titleKey="agency.edit.settings.legal.contact.title"
                headerIcon={<PrivacyTipOutlinedIcon />}
                variant="dialog"
                editButtonPlacement="footer"
                onSave={onSave}
            >
                {({ form }) => (
                    <ContactSettingsFields
                        form={form}
                        type={type}
                        initialDataProtection={initialDataProtection}
                        traegerDpo={traegerDpo}
                    />
                )}
            </CardEditable>
        );
    }

    return (
        <Card
            titleKey="agency.edit.settings.legal.contact.title"
            headerIcon={<PrivacyTipOutlinedIcon />}
            variant="dialog"
        >
            <ContactSettingsFields type={type} initialDataProtection={initialDataProtection} traegerDpo={traegerDpo} />
        </Card>
    );
};
