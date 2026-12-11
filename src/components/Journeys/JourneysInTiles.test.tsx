import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vite-plus/test';
import { useJourneysInTiles } from './JourneysInTiles';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../hooks/useTenantTopics', () => ({ useTenantTopics: () => ({ data: [] }) }));
vi.mock('../../hooks/useUserRoles.hook', () => ({
    useUserRoles: () => ({ isSuperAdmin: true, hasRole: () => false }),
}));
vi.mock('../../hooks/useUserPermission', () => ({ useUserPermissions: () => ({ can: () => true }) }));
vi.mock('./useJourneyWorkspace', () => ({
    useJourneyWorkspace: () => ({ status: 'ready', platformMissing: true, journeys: [] }),
}));
vi.mock('./GreetingTextsForScope', () => ({
    GreetingTextsForScope: ({ scope }: { scope: { tenantId: string } }) => <p>Träger {scope.tenantId}</p>,
}));

const SpringfieldJourneys = () => {
    const { renderJourneys, dialog } = useJourneysInTiles({ level: 'tenant', tenantId: '2' }, { enabled: true });
    return (
        <>
            {renderJourneys?.('oneOnOne')}
            {dialog}
        </>
    );
};

describe('greeting in the Reisen section', () => {
    it('opens the Träger editor even when the platform has not saved any journeys', async () => {
        render(<SpringfieldJourneys />);

        expect(screen.getByText('journeys.tile.platformFirst')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'journeys.greetingTexts.open' }));

        expect(await screen.findByText('Träger 2')).toBeInTheDocument();
    });
});
