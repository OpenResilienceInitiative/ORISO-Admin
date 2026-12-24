import { useAppConfigContext } from '../context/useAppConfig';
import type { TenantAdminData } from '../types/TenantAdminData';
import type { TenantData } from '../types/tenant';
import { usePublicPlatformBranding } from './usePlatformBranding.hook';
import { useTenantAppearanceFormData } from './useTenantAppearanceFormData';

const PLATFORM_TENANT_ID = '0';

type OwnTheming = NonNullable<TenantAdminData['theming']>;

/**
 * Where a Träger's branding comes from: a value it stores itself wins, an empty one follows the
 * platform (TenantService `EffectiveThemingApplier`).
 *
 * - `ownTheming` is what the Träger stores itself; undefined when it could not be read.
 * - `platformTheming` is the platform's own answer; undefined when there is none, and on the
 *   platform itself.
 * - `canFollowPlatform` is false for the platform itself and for the main Träger of a
 *   single-domain installation: the platform takes its branding from that Träger, so emptying a
 *   value there would remove it for every Träger.
 */
export const useBrandingInheritance = (tenantId: string) => {
    const { settings } = useAppConfigContext();
    const own = useTenantAppearanceFormData(tenantId, { ownOverrides: true });
    const platform = usePublicPlatformBranding();

    const ownTheming: OwnTheming | undefined = own.data ? own.data.theming ?? ({} as OwnTheming) : undefined;
    const platformTheming: TenantData['theming'] | undefined = platform.data?.theming ?? undefined;
    const { multitenancyWithSingleDomainEnabled: singleDomain } = settings;
    const mainSubdomain = settings.mainTenantSubdomainForSingleDomainMultitenancy;
    // On a single domain TenantService stores a subdomain only for the main Träger and blanks every
    // other one, so an empty subdomain is a clear "no". Unknown settings are not: nothing is offered then.
    const isOrMayBeMainTenant =
        singleDomain !== false &&
        (singleDomain === undefined ||
            !mainSubdomain ||
            own.data?.subdomain?.toLowerCase() === mainSubdomain.toLowerCase());

    return {
        ownTheming,
        // The platform inherits from nobody.
        platformTheming: tenantId === PLATFORM_TENANT_ID ? undefined : platformTheming,
        canFollowPlatform:
            tenantId !== PLATFORM_TENANT_ID &&
            ownTheming !== undefined &&
            Boolean(platformTheming) &&
            !isOrMayBeMainTenant,
        isLoading: own.isLoading || platform.isLoading,
        refetchOwn: own.refetch,
    };
};
