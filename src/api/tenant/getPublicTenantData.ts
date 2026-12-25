import { fetchData, FETCH_METHODS, FETCH_ERRORS } from '../fetchData';
import { baseTenantPublicEndpoint } from '../../appConfig';
import getLocationVariables from '../../utils/getLocationVariables';
import { decodeTenantBrandingAssets } from '../../utils/decodeTenantAsset';
import { AppConfigInterface } from '../../types/AppConfigInterface';

const getPublicTenantData = (settings: AppConfigInterface) => {
    const { subdomain } = getLocationVariables();

    const slug = settings.multitenancyWithSingleDomainEnabled
        ? settings.mainTenantSubdomainForSingleDomainMultitenancy
        : subdomain;

    if (slug) {
        const url = `${baseTenantPublicEndpoint}/${slug}`;

        return fetchData({
            url,
            method: FETCH_METHODS.GET,
            skipAuth: true,
            responseHandling: [FETCH_ERRORS.NO_MATCH],
        }).then(decodeTenantBrandingAssets);
    }

    return Promise.resolve(null);
};

/** Effective public settings for the edited tenant; unlike the admin read, this applies inheritance. */
export const getPublicTenantDataById = (tenantId: string) =>
    fetchData({
        url: `${baseTenantPublicEndpoint}/id/${tenantId}`,
        method: FETCH_METHODS.GET,
        skipAuth: true,
        responseHandling: [FETCH_ERRORS.NO_MATCH],
    }).then(decodeTenantBrandingAssets);

export default getPublicTenantData;
