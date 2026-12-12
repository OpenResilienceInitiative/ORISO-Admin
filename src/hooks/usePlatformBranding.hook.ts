import { useQuery } from '@tanstack/react-query';
import { getPublicPlatformBranding } from '../api/tenant/getPublicPlatformBranding';
import type { TenantData } from '../types/tenant';
import { usePublicTenantData } from './usePublicTenantData.hook';

export const PLATFORM_BRANDING_KEY = 'public-platform-branding';

type Theming = TenantData['theming'] | null | undefined;

/**
 * The branding the whole Admin is painted in: the platform's (ORISO-TenantService#416) when the
 * TenantService answers, otherwise the tenant lookup the Admin has always used (on a single-domain
 * installation the main Träger). A platform answer wins even without a colour: a fresh
 * installation then keeps the neutral ORISO default instead of borrowing a Träger's colour.
 */
export const pickPlatformTheming = (platform: TenantData | null | undefined, tenant: Theming): Theming =>
    platform?.theming ?? tenant;

/**
 * The platform's own answer (GET /tenant/public/platform) with no fallback: `data` is null when the
 * TenantService gave none. For values that must really be the platform's, such as the Grautonwärme a
 * Träger resets to; never the current domain's tenant.
 */
export const usePublicPlatformBranding = () =>
    useQuery({
        queryKey: [PLATFORM_BRANDING_KEY],
        queryFn: async () => {
            try {
                return await getPublicPlatformBranding();
            } catch {
                return null;
            }
        },
        retry: false,
        staleTime: 60_000,
    });

export const usePlatformBranding = () => {
    const platform = usePublicPlatformBranding();
    const tenant = usePublicTenantData();

    const tenantSettled = tenant.isFetched || !tenant.isLoading;
    return {
        theming: pickPlatformTheming(platform.data, tenant.data?.theming),
        // The tenant answer only matters when the platform gives no theming, so wait for it only then.
        isReady: platform.isFetched && (platform.data?.theming != null || tenantSettled),
    };
};
