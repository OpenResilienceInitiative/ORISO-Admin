import { tenantAdminEndpoint } from '../../appConfig';
import type { SessionPolicyChange, SessionPolicySettings } from '../../types/SessionPolicySettings';
import { FETCH_ERRORS, FETCH_METHODS, FETCH_SUCCESS, fetchData } from '../fetchData';

const url = `${tenantAdminEndpoint}/controls/session-policy`;
const responseHandling = [
    FETCH_ERRORS.BAD_REQUEST,
    FETCH_ERRORS.CONFLICT,
    FETCH_ERRORS.FORBIDDEN,
    FETCH_ERRORS.CATCH_ALL_SILENT,
];

/** Platform admins only; the TenantService enforces it (ORISO-TenantService#400). */
export const getSessionPolicySettings = () =>
    fetchData({
        url,
        method: FETCH_METHODS.GET,
        skipAuth: false,
        responseHandling,
    }) as Promise<SessionPolicySettings>;

export const updateSessionPolicySettings = (settings: SessionPolicySettings) =>
    fetchData({
        url,
        method: FETCH_METHODS.PUT,
        skipAuth: false,
        bodyData: JSON.stringify(settings),
        responseHandling: [...responseHandling, FETCH_SUCCESS.CONTENT],
    }) as Promise<SessionPolicySettings>;

export const getSessionPolicyHistory = () =>
    fetchData({
        url: `${url}/history`,
        method: FETCH_METHODS.GET,
        skipAuth: false,
        responseHandling,
    }) as Promise<SessionPolicyChange[]>;
