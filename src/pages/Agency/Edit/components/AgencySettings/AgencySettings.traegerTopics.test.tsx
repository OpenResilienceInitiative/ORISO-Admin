// The component under test is still an antd form; this adds no production use.
// eslint-disable-next-line no-restricted-imports
import { Form } from 'antd';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { AgencySettings } from './index';

const mocks = vi.hoisted(() => ({
    settings: {} as Record<string, unknown>,
    isSuperAdmin: true,
}));

const ownTopics = [{ id: 1, name: 'Own topic' }];
const catalogue = {
    groups: [],
    topics: [
        { id: 1, tenantId: 1, status: 'ACTIVE', name: { de: 'Eigenes Thema', en: 'Own topic' } },
        { id: 2, tenantId: 7, status: 'ACTIVE', name: { de: 'Nord Thema', en: 'North topic' } },
        { id: 3, tenantId: 7, status: 'INACTIVE', name: { de: 'Nord alt', en: 'North retired' } },
        { id: 4, tenantId: 8, status: 'ACTIVE', name: { de: 'Sued Thema', en: 'South topic' } },
    ],
};

vi.mock('react-i18next', () => ({
    useTranslation: () => {
        const t = (key: string) => key;
        return Object.assign([t], { t, i18n: { language: 'en' } });
    },
}));
vi.mock('../../../../../context/FeatureContext', () => ({ useFeatureContext: () => ({ isEnabled: () => false }) }));
vi.mock('../../../../../context/useAppConfig', () => ({ useAppConfigContext: () => ({ settings: mocks.settings }) }));
vi.mock('../../../../../hooks/useReleasesToggle.hook', () => ({
    useReleasesToggle: () => ({ isEnabled: () => false }),
}));
vi.mock('../../../../../hooks/useUserRoles.hook', () => ({
    useUserRoles: () => ({ isSuperAdmin: mocks.isSuperAdmin }),
}));
vi.mock('../../../../../hooks/useTenantTopics', () => ({
    useTenantTopics: () => ({ data: ownTopics, isLoading: false }),
}));
vi.mock('../../../../../hooks/useTopicCatalogue', () => ({
    useTopicCatalogue: () => ({ data: catalogue, isLoading: false, isError: false }),
}));
vi.mock('../../../../../api/tenant/searchTenantData', () => ({
    searchTenantData: () =>
        Promise.resolve({
            data: [
                { id: 7, name: 'Caritas Nord' },
                { id: 8, name: 'Caritas Süd' },
            ],
        }),
}));

let selectedTopics: unknown;

const Probe = () => {
    selectedTopics = Form.useWatch('topicIds');
    return null;
};

const renderSettings = () =>
    render(
        <Form>
            <AgencySettings isEditMode={false} asFields />
            <Probe />
        </Form>,
    );

const pickTraeger = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
    await user.click(screen.getByRole('combobox', { name: /agency\.edit\.general\.more_settings\.tenant\.title/ }));
    await user.click(await screen.findByRole('option', { name }));
};

const openTopics = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('combobox', { name: /agency\.edit\.settings\.departments/ }));

const offered = () => screen.getAllByRole('option').map((option) => option.textContent);

describe('AgencySettings topics per Träger (ORISO-Admin#1496)', () => {
    beforeEach(() => {
        mocks.settings = { multitenancyEnabled: true, multitenancyWithSingleDomainEnabled: false };
        mocks.isSuperAdmin = true;
        selectedTopics = undefined;
    });

    it('offers a platform admin only the active topics of the chosen Träger, and follows a change', async () => {
        const user = userEvent.setup();
        renderSettings();

        await pickTraeger(user, 'Caritas Nord');
        await openTopics(user);
        expect(offered()).toEqual(['North topic']);
        await user.click(screen.getByRole('option', { name: 'North topic' }));
        await user.keyboard('{Escape}');
        expect(selectedTopics).toHaveLength(1);

        await pickTraeger(user, 'Caritas Süd');
        await waitFor(() => expect(selectedTopics).toHaveLength(0));
        await openTopics(user);
        expect(offered()).toEqual(['South topic']);
    });

    it('keeps the shared list on a single shared domain', async () => {
        mocks.settings = { multitenancyEnabled: false, multitenancyWithSingleDomainEnabled: true };
        const user = userEvent.setup();
        renderSettings();

        await openTopics(user);
        expect(offered()).toEqual(['Own topic']);
    });

    it('keeps the own list for a Träger admin', async () => {
        mocks.isSuperAdmin = false;
        const user = userEvent.setup();
        renderSettings();

        await openTopics(user);
        expect(offered()).toEqual(['Own topic']);
    });
});
