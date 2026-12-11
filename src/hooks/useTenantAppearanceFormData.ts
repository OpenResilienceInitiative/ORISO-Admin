import { useMemo } from 'react';
import { TenantAdminData } from '../types/TenantAdminData';
import { mapTenantDataToTenantAdminData } from '../utils/mapTenantDataToTenantAdminData';
import { useSingleTenantData } from './useSingleTenantData';
import { useTenantAdminDataMutation } from './useTenantAdminDataMutation.hook';
import { useTenantData } from './useTenantData.hook';

/**
 * Appearance / general theme-settings cards need tenantadmin-shaped data, but
 * GET /service/tenantadmin/{id} currently 500s for some tenants on pre-dev.
 * When the form targets the signed-in tenant, seed from the healthy
 * GET /service/tenant path and skip the broken tenantadmin prefetch (same
 * pattern as GlobalLoginSettingsPage / PR #299).
 */
export const useTenantAppearanceFormData = (
    tenantId: string,
    {
        successMessageKey,
        ownOverrides = false,
        readStoredSettings = false,
    }: {
        successMessageKey?: string | null;
        ownOverrides?: boolean;
        /**
         * Read GET /service/tenantadmin/{id} for the signed-in tenant unless its data carries stored settings. GET /service/tenant
         * never carries `settings.extendedSettings` (form of address, welcome message), so a card
         * showing those must not be seeded from it (A-W3).
         */
        readStoredSettings?: boolean;
    } = {},
) => {
    const { data: tenantData, isLoading: isTenantLoading } = useTenantData();
    const seedTenantAdminData = useMemo(() => {
        if (ownOverrides || tenantData?.id == null || tenantId === '' || tenantId === 'add') {
            return undefined;
        }

        if (String(tenantData.id) !== String(tenantId)) {
            return undefined;
        }

        const seed = mapTenantDataToTenantAdminData(tenantData);
        // A seed without stored extended settings cannot answer a card that shows them (A-W3).
        if (readStoredSettings && seed.settings?.extendedSettings == null) {
            return undefined;
        }

        return seed;
    }, [tenantData, tenantId, ownOverrides, readStoredSettings]);

    const shouldFetchTenantAdmin = !!tenantId && tenantId !== 'add' && !seedTenantAdminData;
    const {
        data: tenantAdminData,
        isLoading: isAdminLoading,
        isError,
        refetch,
    } = useSingleTenantData({
        id: tenantId,
        enabled: shouldFetchTenantAdmin,
        // A card reading stored settings shows its own error instead of leaving the page.
        keepPageOnError: readStoredSettings,
    });

    const { mutate, mutateAsync, isPending } = useTenantAdminDataMutation({
        id: tenantId,
        seedTenantAdminData,
        prefetchTenantAdminData: !seedTenantAdminData,
        ...(successMessageKey === undefined ? {} : { successMessageKey }),
    });

    // The API adapter may turn a caught read failure into { name: '' }.
    // Never treat that response, or a different tenant, as verified own overrides.
    const invalidOwnData =
        ownOverrides &&
        !isAdminLoading &&
        (tenantAdminData?.id == null || String(tenantAdminData.id) !== String(tenantId));
    return {
        data: (invalidOwnData ? undefined : tenantAdminData ?? seedTenantAdminData) as TenantAdminData | undefined,
        isLoading: seedTenantAdminData ? isTenantLoading : isAdminLoading,
        isError: isError || invalidOwnData,
        /** Reads GET /service/tenantadmin/{id} again, e.g. when the server stores a value other than the one sent. */
        refetch,
        mutate,
        mutateAsync,
        isPending,
    };
};
