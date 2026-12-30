import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { runtimeConfig } from '../../config/runtimeConfig';
import { AdminMobileNavBar } from './AdminMobileNavBar';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, fallback?: string | { defaultValue?: string }) =>
            typeof fallback === 'string' ? fallback : fallback?.defaultValue ?? key,
        i18n: { language: 'de', resolvedLanguage: 'de' },
    }),
}));
// The icons pull in SVG components the unit runner does not transform; they are not under test.
vi.mock('./NavIcon', () => ({ UrlNavIcon: () => null }));
vi.mock('../NavGlyph', () => ({ NavGlyph: () => null }));

// ORISO-Admin#1778: the phone bar has no room for the build label, so the menu card carries it.
describe('AdminMobileNavBar build label', () => {
    const previousRelease = runtimeConfig.platformVersion;

    afterEach(() => {
        runtimeConfig.platformVersion = previousRelease;
        vi.unstubAllEnvs();
    });

    it('shows the version and commit at the foot of the "Mehr" menu', async () => {
        runtimeConfig.platformVersion = 'v2.0.21';
        vi.stubEnv('VITE_BUILD_COMMIT', 'c'.repeat(40));
        render(
            <MemoryRouter initialEntries={['/admin']}>
                <AdminMobileNavBar
                    items={[{ key: 'home', to: '/admin', label: 'Start', iconPath: '/admin' }]}
                    logout={{ label: 'Verlassen', onLogout: vi.fn() }}
                    currentPath="/admin"
                />
            </MemoryRouter>,
        );

        expect(screen.queryByTestId('build-identity')).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'Mehr' }));

        const menu = screen.getByRole('dialog', { name: 'Mehr' });
        expect(within(menu).getByTestId('build-identity')).toHaveTextContent('v2.0.21 - ccccccc');
    });
});

// ORISO-Admin#1761: the key of an add-on entry holds ":", which i18next reads as a namespace separator.
describe('AdminMobileNavBar add-on entries', () => {
    it('shows the add-on’s own description instead of looking up a translation', async () => {
        render(
            <MemoryRouter initialEntries={['/admin']}>
                <AdminMobileNavBar
                    items={[
                        { key: 'home', to: '/admin', label: 'Start', iconPath: '/admin' },
                        {
                            key: 'addon:befragungen:editor',
                            to: '/admin/addon-apps/befragungen/editor',
                            label: 'Befragungen',
                            iconPath: '/admin/addon-apps/befragungen/editor',
                            addon: { description: 'Fragebögen bauen' },
                        },
                    ]}
                    logout={{ label: 'Verlassen', onLogout: vi.fn() }}
                    currentPath="/admin"
                />
            </MemoryRouter>,
        );

        await userEvent.click(screen.getByRole('button', { name: 'Mehr' }));

        const menu = screen.getByRole('dialog', { name: 'Mehr' });
        expect(within(menu).getByText('Fragebögen bauen')).toBeInTheDocument();
        expect(menu).not.toHaveTextContent('addon:');
        expect(menu).not.toHaveTextContent('.description');
    });
});
