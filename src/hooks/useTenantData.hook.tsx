import { useQuery, useQueryClient } from '@tanstack/react-query';
import getTenantData from '../api/tenant/getTenantData';
import { useAppConfigContext } from '../context/useAppConfig';
import { TenantData } from '../types/tenant';
import { useUserRoles } from './useUserRoles.hook';
import { fetchPublicTenantBySlug } from './publicTenantQuery';

export const TENANT_DATA_KEY = 'tenant-data';
export const useTenantData = () => {
    const { settings } = useAppConfigContext();
    const queryClient = useQueryClient();
    const { tenantId, isStatisticsReader } = useUserRoles();
    const tenantKey = [TENANT_DATA_KEY, tenantId ?? 'no-tenant-claim'];

    return useQuery<TenantData>({
        queryKey: isStatisticsReader ? [...tenantKey, 'statistics-reader'] : tenantKey,
        queryFn: async ({ signal }) => {
            const fallback = { settings: {}, licensing: {} };
            try {
                const tenant = await fetchPublicTenantBySlug(queryClient, settings);
                signal.throwIfAborted();
                if (!tenant) return fallback;
                // Statistics readers can use public branding. Tenant details are restricted to administrators.
                return isStatisticsReader
                    ? tenant
                    : await getTenantData(tenant, settings.multitenancyWithSingleDomainEnabled, signal);
            } catch {
                signal.throwIfAborted();
                return fallback;
            }
        },
        staleTime: 60_000,
    });
};
