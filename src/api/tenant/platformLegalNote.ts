import { tenantAdminEndpoint } from '../../appConfig';
import { FETCH_ERRORS, FETCH_METHODS, fetchData } from '../fetchData';

/** Plain text per language; shown on the login screen before any tenant is known (ORISO-Admin#698). */
export interface PlatformLegalNote {
    imprint?: Record<string, string>;
    dataProtection?: Record<string, string>;
}

const url = () => `${tenantAdminEndpoint}/platform-legal-note`;

/** `GET /tenantadmin/platform-legal-note`, superadmin only. */
export const getPlatformLegalNote = () =>
    fetchData({
        url: url(),
        method: FETCH_METHODS.GET,
        skipAuth: false,
        responseHandling: [FETCH_ERRORS.CATCH_ALL],
    }) as Promise<PlatformLegalNote>;

/** Replaces both notes (`PUT`, superadmin only). */
export const updatePlatformLegalNote = (body: PlatformLegalNote) =>
    fetchData({
        url: url(),
        method: FETCH_METHODS.PUT,
        skipAuth: false,
        bodyData: JSON.stringify(body),
        responseHandling: [FETCH_ERRORS.CATCH_ALL],
    }) as Promise<PlatformLegalNote>;
