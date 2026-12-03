import { useEffect } from 'react';
import { usePlatformBranding } from '../../hooks/usePlatformBranding.hook';
import { applyBrandingFavicon } from '../../utils/applyBrandingFavicon';
import { resolveBrandingFavicon } from '../../utils/resolveBrandingFavicon';

/**
 * Puts the branding favicon into the browser tab.
 *
 * AdminApp mounts the platform default on public routes and once a protected
 * route admits the session. The default is the platform branding (ORISO-TenantService#416),
 * falling back to the shared public tenant query; without any favicon the neutral static
 * placeholder in `public/` stays.
 *
 * `tenantFavicon` is the optional, more specific override that `<App />` passes
 * once a signed-in admin's own tenant data has loaded — see
 * {@link resolveBrandingFavicon} for the full order.
 */
export const TenantFavicon = ({ tenantFavicon }: { tenantFavicon?: string }) => {
    const { theming } = usePlatformBranding();
    const platformFavicon = theming?.favicon;

    useEffect(() => {
        const favicon = resolveBrandingFavicon(tenantFavicon, platformFavicon);
        if (!favicon) return;
        applyBrandingFavicon(favicon);
    }, [tenantFavicon, platformFavicon]);

    return null;
};

export default TenantFavicon;
