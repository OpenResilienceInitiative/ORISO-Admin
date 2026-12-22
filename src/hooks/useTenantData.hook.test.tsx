import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { getAccessTokenForRequests } from '../api/auth/auth';
import { UserRole } from '../enums/UserRole';
import { TENANT_DATA_KEY, useTenantData } from './useTenantData.hook';

vi.mock('../api/auth/auth', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../api/auth/auth')>()),
    getAccessTokenForRequests: vi.fn(),
}));

vi.mock('../context/useAppConfig', () => ({
    useAppConfigContext: () => ({
        settings: {
            multitenancyWithSingleDomainEnabled: true,
            mainTenantSubdomainForSingleDomainMultitenancy: 'platform',
        },
    }),
}));

const signedInAs = (...roles: UserRole[]) => {
    const payload = btoa(JSON.stringify({ tenantId: 0, realm_access: { roles } }));
    vi.mocked(getAccessTokenForRequests).mockReturnValue(`header.${payload}.signature`);
};

const newWrapper = (client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => {
    return ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
};

const publicTenant = { id: 1, theming: { assistantName: 'Public platform branding' } };
const privateTenant = { ...publicTenant, settings: { activeLanguages: ['de'] } };

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

describe('tenant data for statistics readers', () => {
    it('loads public platform branding without requesting private tenant data', async () => {
        signedInAs(UserRole.StatisticsReader);
        const requests: string[] = [];
        vi.stubGlobal(
            'fetch',
            vi.fn(async (request: Request) => {
                const path = new URL(request.url).pathname;
                requests.push(path);
                return path === '/service/tenant/public/platform'
                    ? Response.json(publicTenant)
                    : new Response(null, { status: 403 });
            }),
        );

        const { result } = renderHook(() => useTenantData(), { wrapper: newWrapper() });
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(requests).toEqual(['/service/tenant/public/platform']);
        expect(result.current.data).toEqual(publicTenant);
    });

    it.each([
        { name: 'platform admin', roles: [UserRole.TenantAdmin, UserRole.AgencyAdmin] },
        {
            name: 'platform admin who also holds the reader role',
            roles: [UserRole.TenantAdmin, UserRole.AgencyAdmin, UserRole.StatisticsReader],
        },
    ])('keeps private details for a $name separate from the pure reader sharing tenant zero', async ({ roles }) => {
        signedInAs(...roles);
        const requests: string[] = [];
        vi.stubGlobal(
            'fetch',
            vi.fn(async (request: Request) => {
                const path = new URL(request.url).pathname;
                requests.push(path);
                return Response.json(path === '/service/tenant/1' ? privateTenant : publicTenant);
            }),
        );

        const { result, rerender } = renderHook(() => useTenantData(), { wrapper: newWrapper() });
        await waitFor(() => expect(result.current.data?.settings).toEqual(privateTenant.settings));
        expect(requests).toEqual(['/service/tenant/public/platform', '/service/tenant/1']);

        signedInAs(UserRole.StatisticsReader);
        rerender();
        expect(result.current.data?.settings).toBeUndefined();
        await waitFor(() => expect(result.current.data).toEqual(publicTenant));
        expect(requests).toHaveLength(2);
    });

    it('does not continue the private tenant read after a reader replaces the admin session', async () => {
        signedInAs(UserRole.TenantAdmin, UserRole.AgencyAdmin);
        const requests: string[] = [];
        let finishPublicLookup: (response: Response) => void;
        const publicLookup = new Promise<Response>((resolve) => {
            finishPublicLookup = resolve;
        });
        vi.stubGlobal(
            'fetch',
            vi.fn(async (request: Request) => {
                const path = new URL(request.url).pathname;
                requests.push(path);
                return path === '/service/tenant/public/platform' ? publicLookup : new Response(null, { status: 403 });
            }),
        );

        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const { result, rerender } = renderHook(() => useTenantData(), { wrapper: newWrapper(client) });
        await waitFor(() => expect(requests).toEqual(['/service/tenant/public/platform']));

        signedInAs(UserRole.StatisticsReader);
        rerender();
        await act(async () => finishPublicLookup(Response.json(publicTenant)));

        await waitFor(() => expect(result.current.data).toEqual(publicTenant));
        expect(requests).toEqual(['/service/tenant/public/platform']);
        expect(client.getQueryData([TENANT_DATA_KEY, 0])).toBeUndefined();
    });
});
