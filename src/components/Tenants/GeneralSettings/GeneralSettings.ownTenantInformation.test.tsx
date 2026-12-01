import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { GeneralSettings } from './index';

const roles = vi.hoisted(() => ({ isSuperAdmin: false }));

vi.mock('../../../hooks/useUserRoles.hook', () => ({ useUserRoles: () => roles }));
vi.mock('../../../hooks/useUserPermission', () => ({ useUserPermissions: () => ({ can: () => true }) }));
vi.mock('../../../hooks/useTenantData.hook', () => ({ useTenantData: () => ({ data: { id: 7 } }) }));
vi.mock('../../../hooks/useAppearanceEditingRights.hook', () => ({
    useAppearanceEditingRights: () => ({ editable: true, isLoading: false, save: vi.fn() }),
}));
vi.mock('../OwnTenantInformation', () => ({ OwnTenantInformation: () => <i data-testid="own-tenant-information" /> }));
vi.mock('../../../pages/Tenants/Edit/General/TraegerContactPersonTile', () => ({
    TraegerContactPersonTile: ({ tenantId }: { tenantId: number }) => (
        <i data-testid="traeger-contact-person" data-tenant-id={tenantId} />
    ),
}));
vi.mock('./components/LogoAndFavicon', () => ({ LogoAndFavicon: () => <i data-testid="logo" /> }));
vi.mock('./components/AssistantIdentity', () => ({ AssistantIdentity: () => <i data-testid="assistant" /> }));
vi.mock('./components/Languages', () => ({ Languages: () => <i data-testid="languages" /> }));
vi.mock('./components/ThemeBuilder', () => ({ ThemeBuilder: () => <i data-testid="theme" /> }));
vi.mock('./components/AvatarSets', () => ({ AvatarSets: () => <i data-testid="avatar-sets" /> }));
vi.mock('./components/NameAndSlogan', () => ({ NameAndSlogan: () => <i data-testid="name" /> }));
vi.mock('./components/TypeOfLanguage', () => ({ TypeOfLanguage: () => <i data-testid="language-type" /> }));
vi.mock('./components/EditingRightsCard', () => ({ EditingRightsCard: () => <i data-testid="rights" /> }));

describe('GeneralSettings: the Träger admin sees their own Träger information (ORISO-Admin#1466)', () => {
    beforeEach(() => {
        roles.isSuperAdmin = false;
    });

    it('shows the Träger information first on the Träger admin master data tab', () => {
        const { container } = render(<GeneralSettings section="masterData" />);

        const order = Array.from(container.querySelectorAll('[data-admin-card-grid-item] > [data-testid]')).map(
            (tile) => tile.getAttribute('data-testid'),
        );
        expect(order).toEqual(['own-tenant-information', 'traeger-contact-person', 'name', 'language-type', 'rights']);
    });

    // The two-column span is geometry; the browser story `MasterData` checks it.
    it('puts the Träger information and the contact person in the same first row', () => {
        render(<GeneralSettings section="masterData" />);

        const information = screen.getByTestId('own-tenant-information').parentElement;
        const contact = screen.getByTestId('traeger-contact-person').parentElement;
        // The two tall tiles share the first raster row; the short tiles follow in a row of their own.
        expect(information?.parentElement).toBe(contact?.parentElement);
        expect(screen.getByTestId('name').closest('[data-admin-card-grid]')).not.toBe(information?.parentElement);
    });

    it('lets the Träger admin set the default contact person of their own Träger (ORISO-Admin#1534)', () => {
        render(<GeneralSettings section="masterData" />);

        expect(screen.getByTestId('traeger-contact-person')).toHaveAttribute('data-tenant-id', '7');
    });

    it('leaves the platform admin alone: the Träger page brings its own editable card', () => {
        roles.isSuperAdmin = true;
        render(<GeneralSettings section="masterData" />);

        expect(screen.queryByTestId('own-tenant-information')).toBeNull();
        expect(screen.queryByTestId('traeger-contact-person')).toBeNull();
    });

    it('shows the tiles the embedding page brings instead of its own card', () => {
        render(<GeneralSettings section="masterData" leadingTiles={<i data-testid="page-tile" />} />);

        expect(screen.getByTestId('page-tile')).toBeInTheDocument();
        expect(screen.queryByTestId('own-tenant-information')).toBeNull();
        expect(screen.queryByTestId('traeger-contact-person')).toBeNull();
    });

    it('keeps the appearance tab free of it', () => {
        render(<GeneralSettings section="appearance" />);

        expect(screen.queryByTestId('own-tenant-information')).toBeNull();
        expect(screen.queryByTestId('traeger-contact-person')).toBeNull();
    });
});
