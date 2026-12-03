import { fetchData, FETCH_METHODS, FETCH_ERRORS } from '../fetchData';
import { baseTenantPublicEndpoint } from '../../appConfig';
import { decodeTenantBrandingAssets } from '../../utils/decodeTenantAsset';
import type { TenantData } from '../../types/tenant';

/**
 * The platform branding (TenantService `GET /tenant/public/platform`, ORISO-TenantService#416):
 * tenant 0 with its gaps filled from the main Träger, including the platform colour.
 * Resolves `null` when the endpoint is missing (older TenantService: 404) or fails, so the caller
 * falls back to the tenant lookup the Admin already uses.
 */
export const getPublicPlatformBranding = (): Promise<TenantData | null> =>
    fetchData({
        url: `${baseTenantPublicEndpoint}/platform`,
        method: FETCH_METHODS.GET,
        skipAuth: true,
        // Optional branding: a 403 must fall back silently, never redirect to access-denied.
        responseHandling: [FETCH_ERRORS.NO_MATCH, FETCH_ERRORS.FORBIDDEN_SILENT],
    })
        .then((result: unknown) => (result ? (decodeTenantBrandingAssets(result) as TenantData) : null))
        .catch(() => null);
