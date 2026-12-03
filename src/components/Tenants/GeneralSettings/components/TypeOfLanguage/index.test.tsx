// @vitest-environment oriso-jsdom
import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { TypeOfLanguage } from './index';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('../../../../../api/tenant/getSingleTenantData', () => ({
    getSingleTenantData: vi.fn(),
}));

vi.mock('../../../../../hooks/useTenantData.hook', () => ({
    TENANT_DATA_KEY: 'tenant-data',
    useTenantData: vi.fn(),
}));

vi.mock('../../../../../hooks/useTenantAdminDataMutation.hook', () => ({
    useTenantAdminDataMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
}));

import { getSingleTenantData } from '../../../../../api/tenant/getSingleTenantData';
import { useTenantData } from '../../../../../hooks/useTenantData.hook';

const getSingleTenantDataMock = vi.mocked(getSingleTenantData);
const useTenantDataMock = vi.mocked(useTenantData);

const renderCard = (tenantId: string) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <TypeOfLanguage tenantId={tenantId} />
        </QueryClientProvider>,
    );
};

const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement;

/**
 * A-W3: the form of address lives in the Träger's consulting type. Only GET /service/tenantadmin
 * returns it (as settings.extendedSettings); GET /service/tenant never does. The master data page
 * of the signed-in Träger used to seed the card from the latter, so neither option was selected.
 */
describe('TypeOfLanguage (A-W3)', () => {
    beforeEach(() => {
        // The signed-in Träger, as GET /service/tenant/1 returns it: no extended settings.
        useTenantDataMock.mockReturnValue({
            data: { id: 1, name: 'caritas-berlin', settings: { extendedSettings: null } },
            isLoading: false,
        } as never);
    });

    afterEach(() => {
        cleanup();
        getSingleTenantDataMock.mockReset();
    });

    it('shows the stored formal address of the signed-in Träger', async () => {
        getSingleTenantDataMock.mockResolvedValue({
            id: 1,
            name: 'caritas-berlin',
            settings: { extendedSettings: { languageFormal: true } },
        } as never);

        renderCard('1');

        await waitFor(() => expect(radio('tenants.typeOfLanguage.radio.formal').checked).toBe(true));
        expect(radio('tenants.typeOfLanguage.radio.informal').checked).toBe(false);
        expect(getSingleTenantDataMock).toHaveBeenCalledWith('1', { keepPageOnError: true });
    });

    it('shows the stored informal address of the signed-in Träger', async () => {
        getSingleTenantDataMock.mockResolvedValue({
            id: 1,
            name: 'caritas-berlin',
            settings: { extendedSettings: { languageFormal: false } },
        } as never);

        renderCard('1');

        await waitFor(() => expect(radio('tenants.typeOfLanguage.radio.informal').checked).toBe(true));
        expect(radio('tenants.typeOfLanguage.radio.formal').checked).toBe(false);
    });

    it('shows the stored value when a platform admin opens another Träger', async () => {
        getSingleTenantDataMock.mockResolvedValue({
            id: 7,
            name: 'Other Träger',
            settings: { extendedSettings: { languageFormal: true } },
        } as never);

        renderCard('7');

        await waitFor(() => expect(radio('tenants.typeOfLanguage.radio.formal').checked).toBe(true));
        expect(getSingleTenantDataMock).toHaveBeenCalledWith('7', { keepPageOnError: true });
    });

    it('stays on the page and shows an inline error instead of an empty selection when the read fails', async () => {
        getSingleTenantDataMock.mockRejectedValue(new Error('FORBIDDEN'));

        renderCard('1');

        await waitFor(() => expect(screen.getAllByText('notify.tile.notLoaded').length).toBeGreaterThan(0));
        expect(screen.queryByRole('radio')).toBeNull();
        expect(getSingleTenantDataMock).toHaveBeenCalledWith('1', { keepPageOnError: true });
    });
});
