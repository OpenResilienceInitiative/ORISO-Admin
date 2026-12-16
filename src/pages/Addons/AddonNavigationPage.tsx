import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminEmpty } from '../../components/AdminEmpty';
import { Page } from '../../components/Page';
import { AddonMount } from '../../addons/AddonMount';
import { addonNavigationEntries } from '../../addons/addonNavigation';
import { ADMIN_NAVIGATION_SLOT } from '../../addons/addonTypes';
import { useTenantData } from '../../hooks/useTenantData.hook';
import { useUserRoles } from '../../hooks/useUserRoles.hook';
import { AddonsLoading } from './AddonsLoading';
import { ownAddonTenant } from './AddonsLayout';
import { useAddonRegistry } from './useAddons';

/**
 * Mounts an add-on app that has an entry of its own in the navigation (`admin.navigation`): a page
 * of its own, without the tabs of the "Add-ons" section. Like an `admin.page` app it acts for the
 * caller's own Träger.
 */
export const AddonNavigationPage = () => {
    const { t } = useTranslation();
    const { addonName, appId } = useParams();
    const { isSuperAdmin, tenantId } = useUserRoles();
    const { data: ownTenant } = useTenantData();
    const registry = useAddonRegistry();

    const tenant = useMemo(
        () => ownAddonTenant(isSuperAdmin, tenantId, { id: ownTenant?.id, name: ownTenant?.name }),
        [isSuperAdmin, tenantId, ownTenant?.id, ownTenant?.name],
    );
    const entry = useMemo(
        () =>
            addonNavigationEntries(registry.data?.addons ?? []).find(
                (candidate) => candidate.addon.name === addonName && candidate.app.id === appId,
            ),
        [registry.data, addonName, appId],
    );

    let content;
    if (registry.isLoading) {
        content = <AddonsLoading />;
    } else if (!entry) {
        content = <AdminEmpty description={t('addons.page.notFound')} />;
    } else {
        content = (
            <AddonMount
                key={entry.to}
                addon={entry.addon}
                app={entry.app}
                tenant={tenant ?? {}}
                slot={ADMIN_NAVIGATION_SLOT}
            />
        );
    }

    return <Page>{content}</Page>;
};

export default AddonNavigationPage;
