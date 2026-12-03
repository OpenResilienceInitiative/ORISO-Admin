import { tenantAdminEndpoint } from '../../appConfig';
import { FETCH_METHODS, fetchData } from '../fetchData';

export interface TenantApproval {
    id: number;
    approved: boolean;
}

/**
 * The platform operator approves a Träger from public onboarding (T-W12). Until then its
 * Beratungsstellen are not offered to askers. TenantService refuses everyone else with 403.
 */
export const approveTenant = (id: number | string): Promise<TenantApproval> =>
    fetchData({
        url: `${tenantAdminEndpoint}/${id}/approval`,
        method: FETCH_METHODS.PUT,
        skipAuth: false,
        bodyData: JSON.stringify({ approved: true }),
    });
