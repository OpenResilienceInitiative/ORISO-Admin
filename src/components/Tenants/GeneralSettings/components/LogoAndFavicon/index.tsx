import { useTranslation } from 'react-i18next';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import { CardEditable } from '../../../../CardEditable';
import { FormFileUploaderField } from '../../../../FormFileUploaderField';
import { TileSections } from '../../../../TileSections';
import { useBrandingInheritance } from '../../../../../hooks/useBrandingInheritance';
import { useTenantAppearanceFormData } from '../../../../../hooks/useTenantAppearanceFormData';
import { useAppConfigContext } from '../../../../../context/useAppConfig';
import { isReadOnlySetting } from '../../../../../utils/serverSettingsMeta';
import styles from './styles.module.scss';

export const LogoAndFavicon = ({ tenantId, readOnly = false }: { tenantId: string; readOnly?: boolean }) => {
    const { t } = useTranslation();
    const { data, isLoading, mutate } = useTenantAppearanceFormData(tenantId);
    const {
        ownTheming,
        platformTheming,
        canFollowPlatform,
        isLoading: inheritanceLoading,
    } = useBrandingInheritance(tenantId);
    const { settings } = useAppConfigContext();
    const logoReadOnly =
        readOnly ||
        isReadOnlySetting(settings.serverSettingsMeta, [
            'logo',
            'theming.logo',
            'tenantLogo',
            'tenantThemingLogo',
            'brandingLogo',
        ]);
    const faviconReadOnly =
        readOnly ||
        isReadOnlySetting(settings.serverSettingsMeta, [
            'favicon',
            'theming.favicon',
            'tenantFavicon',
            'tenantThemingFavicon',
            'brandingFavicon',
        ]);
    const associationLogoReadOnly =
        readOnly ||
        isReadOnlySetting(settings.serverSettingsMeta, [
            'associationLogo',
            'theming.associationLogo',
            'tenantAssociationLogo',
            'brandingAssociationLogo',
        ]);
    // The form holds only the Träger's own images; an empty one shows the platform's. If the own values
    // could not be read there is nothing safe to edit: a save could overwrite what is stored.
    const own = {
        logo: ownTheming?.logo || null,
        favicon: ownTheming?.favicon || null,
        associationLogo: ownTheming?.associationLogo || null,
    };
    // Without the own images nothing can be called inherited.
    const inherited = ownTheming && platformTheming;
    const initialValues = { ...data, theming: { ...(data?.theming ?? {}), ...own } };
    const saveChangedImages: typeof mutate = (formData, options) => {
        const changed = Object.entries(formData.theming ?? {}).filter(([key, value]) => (value || null) !== own[key]);
        return mutate({ ...formData, theming: Object.fromEntries(changed) }, options);
    };

    return (
        <CardEditable
            key={`branding-images-${tenantId}-${own.logo}-${own.favicon}-${own.associationLogo}-${logoReadOnly}-${faviconReadOnly}-${associationLogoReadOnly}`}
            allowEdit={ownTheming !== undefined && (!logoReadOnly || !faviconReadOnly || !associationLogoReadOnly)}
            readOnlyAccess={readOnly}
            isLoading={isLoading || inheritanceLoading}
            initialValues={initialValues}
            titleKey="settings.images.title"
            subTitle={t<string>('settings.images.howto')}
            onSave={saveChangedImages}
            variant="dialog"
            editButtonPlacement="footer"
            headerIcon={<ImageOutlinedIcon />}
        >
            <TileSections>
                <TileSections.Section id="images-logo" title={t('organisation.logo')} note="512 × 512 px">
                    <FormFileUploaderField
                        name={['theming', 'logo']}
                        disabled={logoReadOnly}
                        row={{
                            inSection: true,
                            title: t('organisation.logo'),
                            inheritedValue: inherited?.logo,
                            canReset: canFollowPlatform,
                            description: `${t('settings.images.purpose.logo')} · ${t('settings.images.formats.photo')}`,
                        }}
                    />
                </TileSections.Section>
                <TileSections.Section id="images-favicon" title={t('organisation.favicon')} note="32 × 32 px">
                    <FormFileUploaderField
                        allowIcon
                        name={['theming', 'favicon']}
                        disabled={faviconReadOnly}
                        row={{
                            inSection: true,
                            title: t('organisation.favicon'),
                            inheritedValue: inherited?.favicon,
                            canReset: canFollowPlatform,
                            description: `${t('settings.images.purpose.favicon')} · ${t(
                                'settings.images.formats.icon',
                            )}`,
                            previewClassName: styles.faviconPreview,
                        }}
                    />
                </TileSections.Section>
                {!settings.multitenancyWithSingleDomainEnabled && (
                    <TileSections.Section
                        id="images-association-logo"
                        title={t('organisation.associationLogo')}
                        note="512 × 512 px"
                    >
                        <FormFileUploaderField
                            name={['theming', 'associationLogo']}
                            disabled={associationLogoReadOnly}
                            row={{
                                inSection: true,
                                title: t('organisation.associationLogo'),
                                inheritedValue: inherited?.associationLogo,
                                canReset: canFollowPlatform,
                                description: `${t('settings.images.purpose.associationLogo')} · ${t(
                                    'settings.images.formats.photo',
                                )}`,
                            }}
                        />
                    </TileSections.Section>
                )}
            </TileSections>
        </CardEditable>
    );
};
