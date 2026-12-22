import { tenantAdminEndpoint } from '../../appConfig';
import { FETCH_ERRORS, FETCH_METHODS, FETCH_SUCCESS, fetchData } from '../fetchData';

/** Plain text per language; shown on the login screen before any tenant is known (ORISO-Admin#698). */
export interface PlatformLegalNote {
    imprint?: Record<string, string>;
    dataProtection?: Record<string, string>;
}

const url = () => `${tenantAdminEndpoint}/platform-legal-note`;

/** `GET /tenantadmin/platform-legal-note`, superadmin only. */
export const getPlatformLegalNote = () =>
    // SAFETY: the TenantService contract (PlatformLegalNoteDTO) defines this response body.
    fetchData({
        url: url(),
        method: FETCH_METHODS.GET,
        skipAuth: false,
        // FORBIDDEN keeps an older TenantService (403 for the unknown path) from redirecting the whole page.
        responseHandling: [FETCH_ERRORS.FORBIDDEN, FETCH_ERRORS.CATCH_ALL],
    }) as Promise<PlatformLegalNote>;

/** Replaces both notes (`PUT`, superadmin only). */
export const updatePlatformLegalNote = (body: PlatformLegalNote) =>
    // SAFETY: CONTENT parses the PUT answer, the stored PlatformLegalNoteDTO.
    fetchData({
        url: url(),
        method: FETCH_METHODS.PUT,
        skipAuth: false,
        bodyData: JSON.stringify(body),
        responseHandling: [FETCH_SUCCESS.CONTENT, FETCH_ERRORS.CATCH_ALL],
    }) as Promise<PlatformLegalNote>;
