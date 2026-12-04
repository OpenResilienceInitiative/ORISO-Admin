import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { pickPlatformTheming, usePlatformBranding } from './usePlatformBranding.hook';
import { getPublicPlatformBranding } from '../api/tenant/getPublicPlatformBranding';
import { usePublicTenantData } from './usePublicTenantData.hook';
import type { TenantData } from '../types/tenant';

vi.mock('../api/tenant/getPublicPlatformBranding', () => ({ getPublicPlatformBranding: vi.fn() }));
vi.mock('./usePublicTenantData.hook', () => ({ usePublicTenantData: vi.fn() }));

const tenantTheming = { primaryColor: '#a5000a' } as TenantData['theming'];
const settledTenant = { data: { theming: tenantTheming }, isFetched: true, isLoading: false };
const pendingTenant = { data: undefined, isFetched: false, isLoading: true };

const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        {children}
    </QueryClientProvider>
);

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('usePlatformBranding', () => {
    it('paints in the platform colour once the platform answers', async () => {
        vi.mocked(getPublicPlatformBranding).mockResolvedValue({
            id: 0,
            theming: { primaryColor: '#2b5797' },
        } as unknown as TenantData);
        vi.mocked(usePublicTenantData).mockReturnValue(settledTenant as never);
        const { result } = renderHook(() => usePlatformBranding(), { wrapper });
        await waitFor(() => expect(result.current.isReady).toBe(true));
        expect(result.current.theming?.primaryColor).toBe('#2b5797');
    });

    it('falls back to the tenant branding when the platform request yields nothing', async () => {
        vi.mocked(getPublicPlatformBranding).mockResolvedValue(null);
        vi.mocked(usePublicTenantData).mockReturnValue(settledTenant as never);
        const { result } = renderHook(() => usePlatformBranding(), { wrapper });
        await waitFor(() => expect(result.current.isReady).toBe(true));
        expect(result.current.theming?.primaryColor).toBe('#a5000a');
    });

    it('does not wait for a pending tenant request when the platform supplies theming', async () => {
        vi.mocked(getPublicPlatformBranding).mockResolvedValue({
            id: 0,
            theming: { primaryColor: '#2b5797' },
        } as unknown as TenantData);
        vi.mocked(usePublicTenantData).mockReturnValue(pendingTenant as never);
        const { result } = renderHook(() => usePlatformBranding(), { wrapper });
        await waitFor(() => expect(result.current.isReady).toBe(true));
        expect(result.current.theming?.primaryColor).toBe('#2b5797');
    });

    it('waits for the tenant request when the platform gives no theming', async () => {
        vi.mocked(getPublicPlatformBranding).mockResolvedValue(null);
        vi.mocked(usePublicTenantData).mockReturnValue(pendingTenant as never);
        const { result } = renderHook(() => usePlatformBranding(), { wrapper });
        await waitFor(() => expect(getPublicPlatformBranding).toHaveBeenCalled());
        await new Promise((resolve) => {
            setTimeout(resolve, 20);
        });
        expect(result.current.isReady).toBe(false);
    });
});

describe('platform branding source', () => {
    it('uses the platform branding when the TenantService answers', () => {
        const platform = { id: 0, theming: { primaryColor: '#2b5797' } } as unknown as TenantData;
        expect(pickPlatformTheming(platform, tenantTheming)?.primaryColor).toBe('#2b5797');
    });

    it('falls back to the existing tenant lookup when the endpoint is missing (404 -> null)', () => {
        expect(pickPlatformTheming(null, tenantTheming)?.primaryColor).toBe('#a5000a');
    });

    it('keeps a colourless platform colourless instead of borrowing a Träger colour', () => {
        const platform = { id: 0, theming: { logo: 'x' } } as unknown as TenantData;
        expect(pickPlatformTheming(platform, tenantTheming)?.primaryColor).toBeUndefined();
    });
});
