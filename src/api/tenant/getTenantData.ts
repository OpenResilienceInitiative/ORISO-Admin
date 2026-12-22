import { fetchData, FETCH_METHODS } from '../fetchData';
import { tenantEndpoint } from '../../appConfig';
import { TenantData } from '../../types/tenant';
import { getAccessTokenForRequests } from '../auth/auth';
import parseJwt from '../../utils/parseJWT';
import { decodeTenantBrandingAssets } from '../../utils/decodeTenantAsset';

const getTenantData = (tenantData: TenantData, useMultiTenancyWithSingleDomain: boolean, signal?: AbortSignal) => {
    const accessToken = getAccessTokenForRequests();

    let tenantId = tenantData.id;

    if (useMultiTenancyWithSingleDomain && accessToken) {
        const access = parseJwt(accessToken || '');
        let tokenTenantId: number | null = null;
        if (typeof access?.tenantId === 'number') {
            tokenTenantId = access.tenantId;
        } else if (typeof access?.tenantId === 'string' && access.tenantId.trim() !== '') {
            tokenTenantId = Number(access.tenantId);
        }
        // Super-admin / technical tokens use tenantId=0 (global scope), but
        // /service/tenant/0 does not exist. Keep public-tenant id in that case.
        if (tokenTenantId !== null && tokenTenantId > 0) {
            tenantId = tokenTenantId;
        }
    }

    const url = `${tenantEndpoint}${tenantId}`;

    return fetchData({
        url,
        method: FETCH_METHODS.GET,
        skipAuth: false,
        responseHandling: [],
        signal,
    }).then((response: any) => {
        const checkNull = (value: string | null) => (!value ? '' : value);
        const result = {
            ...response,
            impressum: checkNull(response.impressum),
            privacy: checkNull(response.privacy),
            termsAndConditions: checkNull(response.termsAndConditions),
            secondaryColor: checkNull(response.secondaryColor),
            address: checkNull(response.address),
            description: checkNull(response.description),
        };

        // Encoded base64 fails the favicon URL check and triggers the platform fallback.
        return decodeTenantBrandingAssets(result);
    });
};

export default getTenantData;
