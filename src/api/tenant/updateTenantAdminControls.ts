import { tenantAdminEndpoint } from '../../appConfig';
import { TenantAdminControls } from '../../types/TenantAdminControls';
import { FETCH_ERRORS, FETCH_METHODS, FETCH_SUCCESS, fetchData } from '../fetchData';

export const updateTenantAdminControls = (body: TenantAdminControls) =>
    fetchData({
        url: `${tenantAdminEndpoint}/controls`,
        method: FETCH_METHODS.PUT,
        skipAuth: false,
        bodyData: JSON.stringify(body),
        responseHandling: body.caseHandoverPolicies
            ? [FETCH_SUCCESS.CONTENT, FETCH_ERRORS.FORBIDDEN_SILENT, FETCH_ERRORS.CATCH_ALL_SILENT]
            : [FETCH_SUCCESS.CONTENT, FETCH_ERRORS.FORBIDDEN_SILENT, FETCH_ERRORS.CATCH_ALL],
    }) as Promise<TenantAdminControls>;
