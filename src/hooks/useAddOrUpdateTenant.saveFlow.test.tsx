import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { TenantAdminData } from '../types/TenantAdminData';

const fetchData = vi.hoisted(() => vi.fn());
const stored = vi.hoisted(() => ({
    id: 7,
    name: 'Caritas Musterstadt',
    subdomain: 'musterstadt',
    licensing: { allowedNumberOfUsers: 5 },
    settings: { featureStatisticsEnabled: true, smtp: { enabled: true } },
}));

vi.mock('../api/fetchData', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../api/fetchData')>()),
    fetchData,
}));
vi.mock('./useSingleTenantData', () => ({ useSingleTenantData: () => ({ data: stored }) }));

// eslint-disable-next-line import/first
import { useAddOrUpdateTenant } from './useAddOrUpdateTenant.hook';
import { INVITE_EMAIL_PREVIEW_KEY } from './useInviteEmailPreview.hook';

const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

const savedBody = async (formData: Record<string, unknown>) => {
    const { result } = renderHook(() => useAddOrUpdateTenant({ id: '7' }), { wrapper });
    result.current.mutate(formData as unknown as TenantAdminData);
    await waitFor(() => expect(fetchData).toHaveBeenCalled());
    return JSON.parse(fetchData.mock.calls[0][0].bodyData);
};

describe('saving Trägerinformationen', () => {
    beforeEach(() => {
        fetchData.mockReset();
        fetchData.mockResolvedValue(stored);
    });

    const addressChange = { name: stored.name, address: 'Neue Straße 2', licensing: stored.licensing };

    it('sends the stored settings along with an address change', async () => {
        const body = await savedBody(addressChange);

        expect(body.address).toBe('Neue Straße 2');
        expect(body.settings).toEqual(stored.settings);
    });

    it('keeps the stored settings when the form sends an empty settings block', async () => {
        const body = await savedBody({ ...addressChange, settings: {} });

        expect(body.settings).toEqual(stored.settings);
    });
});

// ORISO-Frontend#2926: the Träger name is in every invite mail; a rename must not leave the
// cached preview (60 s) showing the old name.
describe('saving Trägerinformationen refreshes the invite-mail preview', () => {
    it("marks this Träger's previews stale and leaves other Träger alone", async () => {
        fetchData.mockReset();
        fetchData.mockResolvedValue(stored);
        const client = new QueryClient();
        client.setQueryData([INVITE_EMAIL_PREVIEW_KEY, null, null, 7, 'de'], { subject: 'old' });
        client.setQueryData([INVITE_EMAIL_PREVIEW_KEY, null, null, 8, 'de'], { subject: 'other' });
        const { result } = renderHook(() => useAddOrUpdateTenant({ id: '7' }), {
            wrapper: ({ children }: { children: ReactNode }) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        });

        await result.current.mutateAsync({ ...stored, name: 'Caritas Neustadt' } as unknown as TenantAdminData);

        expect(client.getQueryState([INVITE_EMAIL_PREVIEW_KEY, null, null, 7, 'de'])?.isInvalidated).toBe(true);
        expect(client.getQueryState([INVITE_EMAIL_PREVIEW_KEY, null, null, 8, 'de'])?.isInvalidated).toBe(false);
    });
});
