import { useTranslation } from 'react-i18next';
import { MuiFormField, useMuiFieldValue } from '../../mui/MuiFormField';

/**
 * The Träger's postal address. Product decision (Frank, 19 Dec, ORISO-Frontend#2926): without one, the
 * mail footer falls back to the platform operator's address (UserService `SenderOrganisation`, where a
 * blank value counts as none), and the admin says so here with "Adresse fehlt". The hint follows the
 * live field value, so it goes away as soon as an address is typed.
 */
export const TraegerAddressField = () => {
    const { t } = useTranslation();
    const address = useMuiFieldValue<string>('address');
    const missing = !address?.trim();

    return (
        <MuiFormField
            name="address"
            label={t('tenants.add.form.address.label')}
            placeholder={t('tenants.add.form.address.placeholder')}
            helpText={missing ? t('tenants.form.address.missing') : undefined}
        />
    );
};
