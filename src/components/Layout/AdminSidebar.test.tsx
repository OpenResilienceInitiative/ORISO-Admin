import React from 'react';
import { afterEach, describe, it, expect, vi } from 'vite-plus/test';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Layout } from 'antd';
import { AdminSidebar, type AdminSidebarNavItem, type AdminSidebarProps } from './AdminSidebar';
import { runtimeConfig } from '../../config/runtimeConfig';

// NavIcon pulls in ~30 SVGs via `ReactComponent`, which the test runner does not transform.
// It is not what we are testing here, so stub it with a lightweight marker.
vi.mock('./NavIcon', () => ({
    NavIcon: ({ path, url }: { path: string; url?: string }) => (
        <span data-testid="nav-icon" data-path={path} data-url={url} />
    ),
}));

const agencyItem: AdminSidebarNavItem = {
    key: 'agency',
    to: '/admin/agency',
    label: 'Agencies',
    iconPath: '/admin/agency',
    activeMatch: { paths: ['/admin/agency'], mode: 'includes' },
};
const statsItem: AdminSidebarNavItem = {
    key: 'stats',
    to: '/admin/statistic',
    label: 'Statistics',
    iconPath: '/admin/statistic',
};
const linksItem: AdminSidebarNavItem = {
    key: 'links',
    to: '/admin/links',
    label: 'Links',
    iconPath: '/admin/links',
    activeMatch: { paths: ['/admin/links/'], mode: 'startsWith' },
};
const accountItem: AdminSidebarNavItem = {
    key: 'account',
    to: '/admin/profil/',
    label: 'Account',
    iconPath: '/admin/profil/',
};

const renderSidebar = (props: Partial<AdminSidebarProps> = {}, initialPath = '/') => {
    const onLogout = vi.fn();
    const merged: AdminSidebarProps = {
        items: [agencyItem, statsItem],
        account: accountItem,
        logout: { label: 'Logout', onLogout },
        currentPath: '/',
        ...props,
    };
    render(
        <MemoryRouter initialEntries={[initialPath]}>
            <Layout>
                <AdminSidebar {...merged} />
            </Layout>
        </MemoryRouter>,
    );
    return { onLogout };
};

describe('AdminSidebar', () => {
    it('renders the provided items as links to their routes', () => {
        renderSidebar();
        expect(screen.getByRole('link', { name: 'Agencies' })).toHaveAttribute('href', '/admin/agency');
        expect(screen.getByRole('link', { name: 'Statistics' })).toHaveAttribute('href', '/admin/statistic');
    });

    it('hands an add-on entry its own icon URL', () => {
        const addonItem: AdminSidebarNavItem = {
            key: 'addon:befragungen:editor',
            to: '/admin/addon-apps/befragungen/editor',
            label: 'Befragungen',
            iconPath: '/admin/addon-apps/befragungen/editor',
            iconUrl: 'https://api.example/service/addons/befragungen/ui/icons/editor.svg',
        };
        renderSidebar({ items: [agencyItem, addonItem] });
        const link = screen.getByRole('link', { name: 'Befragungen' });
        expect(link).toHaveAttribute('href', '/admin/addon-apps/befragungen/editor');
        expect(link.querySelector('[data-testid="nav-icon"]')).toHaveAttribute('data-url', addonItem.iconUrl);
    });

    it('only renders the items it is given (visibility is the caller’s job)', () => {
        renderSidebar({ items: [agencyItem] });
        expect(screen.getByRole('link', { name: 'Agencies' })).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Statistics' })).not.toBeInTheDocument();
    });

    it('renders the account link and a logout button, and fires onLogout on click', async () => {
        const { onLogout } = renderSidebar();
        expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/admin/profil/');
        await userEvent.click(screen.getByRole('button', { name: 'Logout' }));
        expect(onLogout).toHaveBeenCalledTimes(1);
    });

    it('marks an item active when currentPath matches its includes activeMatch', () => {
        renderSidebar({ currentPath: '/admin/agency/edit/5' });
        expect(screen.getByRole('link', { name: 'Agencies' })).toHaveClass('active');
        // statsItem has no activeMatch, so currentPath must not activate it.
        expect(screen.getByRole('link', { name: 'Statistics' })).not.toHaveClass('active');
    });

    it('honours a startsWith activeMatch on sub-routes', () => {
        renderSidebar({ items: [linksItem], currentPath: '/admin/links/tenants' });
        expect(screen.getByRole('link', { name: 'Links' })).toHaveClass('active');
    });

    it('does not activate a startsWith item on the bare base path', () => {
        renderSidebar({ items: [linksItem], currentPath: '/admin/links' });
        expect(screen.getByRole('link', { name: 'Links' })).not.toHaveClass('active');
    });

    it('renders the grouped activity-logs section with its children when provided', () => {
        renderSidebar({
            activityLogs: {
                label: 'Activity logs',
                items: [
                    {
                        key: 'ch',
                        to: '/admin/logs/case-handover',
                        label: 'Case handover',
                        iconPath: '/admin/logs/case-handover',
                    },
                ],
            },
        });
        expect(screen.getByRole('group', { name: 'Activity logs' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Case handover' })).toHaveAttribute(
            'href',
            '/admin/logs/case-handover',
        );
    });

    it('omits the activity-logs section when not provided', () => {
        renderSidebar();
        expect(screen.queryByRole('group')).not.toBeInTheDocument();
    });
});

describe('AdminSidebar tour anchors', () => {
    it('anchors the navigation landmark for the admin introduction', () => {
        renderSidebar();
        expect(screen.getByRole('navigation')).toHaveAttribute('data-tour-target', 'admin-navigation');
    });

    it('anchors every destination by its stable key and the account item as admin-nav-account', () => {
        renderSidebar({ items: [agencyItem, statsItem, linksItem] });

        expect(screen.getByRole('link', { name: 'Agencies' })).toHaveAttribute('data-tour-target', 'admin-nav-agency');
        expect(screen.getByRole('link', { name: 'Statistics' })).toHaveAttribute('data-tour-target', 'admin-nav-stats');
        expect(screen.getByRole('link', { name: 'Links' })).toHaveAttribute('data-tour-target', 'admin-nav-links');
        expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('data-tour-target', 'admin-nav-account');
    });
});

// ORISO-Admin#1778: every screenshot taken after login names the build it shows.
describe('AdminSidebar build label', () => {
    const previousRelease = runtimeConfig.platformVersion;

    afterEach(() => {
        runtimeConfig.platformVersion = previousRelease;
        vi.unstubAllEnvs();
    });

    it('shows the same version and commit as the sign-in footer, below logout', () => {
        runtimeConfig.platformVersion = 'v2.0.21';
        vi.stubEnv('VITE_BUILD_COMMIT', 'a6b74669b6fe20a515c277228bdb42d67eb5a9a9');
        renderSidebar();

        const label = within(screen.getByRole('navigation')).getByTestId('build-identity');
        expect(label).toHaveTextContent('v2.0.21 - a6b7466');
        expect(label).toHaveAttribute('data-platform-version', 'v2.0.21');
        expect(label).toHaveAttribute('data-build-commit', 'a6b74669b6fe20a515c277228bdb42d67eb5a9a9');

        const lowerItems = within(
            screen.getByRole('button', { name: 'Logout' }).closest('ul') as HTMLElement,
        ).getAllByRole('listitem');
        expect(lowerItems.at(-1)).toContainElement(label);
        expect(label.closest('a, button')).toBeNull();
    });

    it('keeps the label behind the two-factor gate, where only logout is offered', () => {
        runtimeConfig.platformVersion = 'v2.0.21';
        vi.stubEnv('VITE_BUILD_COMMIT', 'b'.repeat(40));
        renderSidebar({ items: [], account: undefined });

        expect(screen.getByTestId('build-identity')).toHaveTextContent('v2.0.21 - bbbbbbb');
    });

    it('names a build without a deployed version by its commit alone', () => {
        runtimeConfig.platformVersion = '';
        vi.stubEnv('VITE_BUILD_COMMIT', 'invalid');
        renderSidebar();

        expect(screen.getByTestId('build-identity')).toHaveTextContent(/^unknown$/);
    });
});
