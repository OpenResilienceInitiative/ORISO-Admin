import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { Outlet } from 'react-router-dom';
import i18next from 'i18next';
import type { PropsWithChildren } from 'react';
import { AdminApp } from './AdminApp';
import { queryClient } from './constants/client';
import { UserRole } from './enums/UserRole';
import { setStoryAuth } from './utils/storybook/adminStoryDecorators';
import { clearSessionTokens, setSessionTokens } from './api/auth/tokenSessionStore';
import routePathNames from './appConfig';
import { captureTransportFeedback, type TransportFeedback } from './api/transportFeedback';

const PLATFORM_ICON = 'data:image/vnd.microsoft.icon;base64,AAABAAEAICAA';

const mocks = vi.hoisted(() => ({
    getPublicTenantData: vi.fn(),
    getPublicPlatformBranding: vi.fn(),
    apiServerSettings: vi.fn(),
    protectedRouteReady: true,
}));

vi.mock('./api/tenant/getPublicTenantData', () => ({ default: mocks.getPublicTenantData }));
vi.mock('./api/tenant/getPublicPlatformBranding', () => ({
    getPublicPlatformBranding: mocks.getPublicPlatformBranding,
}));
vi.mock('./api/settings/apiServerSettings', () => ({ apiServerSettings: mocks.apiServerSettings }));

// The unit under test is where the favicon is mounted in the route tree, not what
// the public pages render, so the routed pages are stubbed out.
vi.mock('./pages/Login/Login', async () => {
    const { useAdminFeedback } = await import('./hooks/useAdminFeedback');
    const { theme } = await import('antd');
    const Content = () => {
        const { token } = theme.useToken();
        return <span>Production theme {token.colorPrimary}</span>;
    };
    return {
        Login: () => {
            const feedback = useAdminFeedback();
            const { token } = theme.useToken();
            return (
                <button
                    data-theme={token.colorPrimary}
                    type="button"
                    onClick={() => feedback.message.success(<Content />)}
                >
                    login page
                </button>
            );
        },
    };
});
// Skip the real session bootstrap and shell, while keeping both production
// route tables, the role permission check and the real denial page mounted.
vi.mock('./router/ProtectedRoute', () => ({
    ProtectedRoute: ({ children }: PropsWithChildren) => (mocks.protectedRouteReady ? children : null),
}));
vi.mock('./components/Layout/ProtectedPageLayoutWrapper', () => ({
    default: ({ children }: PropsWithChildren) => children,
}));
vi.mock('./components/DpaBlocker/DpaBlockerGate', () => ({
    DpaBlockerGate: ({ children }: PropsWithChildren) => children,
}));
vi.mock('./hooks/useTenantData.hook', () => ({
    useTenantData: () => ({ isLoading: false }),
}));
vi.mock('./hooks/useUserData.hook', () => ({
    useUserData: () => ({ isLoading: false, data: { twoFactorAuth: { isActive: true } } }),
}));
vi.mock('./hooks/useAccountInactivityActivity.hook', () => ({
    useAccountInactivityActivity: () => undefined,
}));
vi.mock('./pages/lazyPages', async (importOriginal) => {
    const { useAdminDisplay } = await import('./context/AdminDisplayContext');
    const LazyUserProfile = () => {
        const display = useAdminDisplay();
        if (!display) return <p>Profile display missing</p>;

        return (
            <>
                <output aria-label="profile appearance">
                    {[display.schemeChoice, display.contrast, display.textScale].join(' ')}
                </output>
                <button
                    type="button"
                    onClick={() => {
                        display.setSchemeChoice('dark');
                        display.setContrast('high');
                        display.setTextScale(2);
                    }}
                >
                    Set profile appearance
                </button>
            </>
        );
    };
    return {
        ...(await importOriginal<typeof import('./pages/lazyPages')>()),
        LazyTenantSettingsLayout: () => <Outlet />,
        LazyLegalSettingsPage: () => <h1>Tenant legal editor</h1>,
        LazyAgencyPageEdit: () => <h1>Agency editor</h1>,
        LazyUserProfile,
    };
});

const iconHrefs = () =>
    Array.from(document.querySelectorAll<HTMLLinkElement>("link[rel~='icon']")).map((link) =>
        link.getAttribute('href'),
    );

describe('AdminApp', () => {
    beforeEach(async () => {
        await queryClient.cancelQueries();
        queryClient.clear();
        mocks.getPublicTenantData.mockReset();
        // An older TenantService without the platform endpoint: the tenant lookup decides.
        mocks.getPublicPlatformBranding.mockReset();
        mocks.getPublicPlatformBranding.mockResolvedValue(null);
        mocks.protectedRouteReady = true;
        mocks.apiServerSettings.mockReset();
        mocks.apiServerSettings.mockResolvedValue({
            multitenancyWithSingleDomainEnabled: { value: true, readOnly: true },
            mainTenantSubdomainForSingleDomainMultitenancy: { value: 'online-beratung', readOnly: false },
        });
        document.head.innerHTML = `
            <link rel="icon" href="/admin/favicon.ico" />
            <link rel="icon" type="image/png" sizes="32x32" href="/admin/favicon-32x32.png" />
        `;
        window.history.pushState({}, '', '/admin/login');
    });

    it('mounts the snackbar host inside the production themed provider', async () => {
        mocks.getPublicTenantData.mockResolvedValue({});
        render(<AdminApp />);
        const button = await screen.findByRole('button', { name: 'login page' });
        await userEvent.click(button);
        const content = await screen.findByText(`Production theme ${button.getAttribute('data-theme')}`);
        expect(content.closest('[role="status"]')).not.toBeNull();
    });

    it('shows a transport failure from the bootstrap settings request and retains the loading gate', async () => {
        mocks.getPublicTenantData.mockResolvedValue({});
        let report: TransportFeedback = () => {
            throw new Error('Bootstrap did not begin');
        };
        let finish: (value: object) => void = () => undefined;
        mocks.apiServerSettings.mockImplementationOnce(() => {
            report = captureTransportFeedback();
            return new Promise((resolve) => {
                finish = resolve;
            });
        });
        render(<AdminApp />);
        await waitFor(() => expect(mocks.apiServerSettings).toHaveBeenCalledTimes(1));
        expect(screen.queryByRole('button', { name: 'login page' })).not.toBeInTheDocument();
        act(() => report({ content: 'Bootstrap failure', duration: 0 }));
        // An error is announced through the assertive live region, even before the app has loaded.
        const failure = await screen.findByText('Bootstrap failure');
        expect(failure.closest('[role="alert"]')).not.toBeNull();
        await act(async () => {
            finish({});
        });
        expect(await screen.findByRole('button', { name: 'login page' })).toBeInTheDocument();
    });

    it('brands the tab on the anonymous login route, outside the protected tree', async () => {
        mocks.getPublicTenantData.mockResolvedValue({ theming: { favicon: PLATFORM_ICON } });

        render(<AdminApp />);

        await waitFor(() => expect(iconHrefs()).toEqual([PLATFORM_ICON, PLATFORM_ICON]));
        expect(mocks.getPublicTenantData).toHaveBeenCalledTimes(1);
    });

    it('paints the public sign-in stage in the platform colour, like the sidebar', async () => {
        mocks.getPublicPlatformBranding.mockResolvedValue({ theming: { primaryColor: '#2b5797' } });
        mocks.getPublicTenantData.mockResolvedValue({ theming: { primaryColor: '#c4007a' } });

        render(<AdminApp />);

        await waitFor(() =>
            expect(document.documentElement.style.getPropertyValue('--admin-stage-surface')).toBe('#2b5797'),
        );
    });

    it('falls back to the tenant colour on the sign-in stage when the platform gives none', async () => {
        mocks.getPublicTenantData.mockResolvedValue({ theming: { primaryColor: '#c4007a' } });

        render(<AdminApp />);

        await waitFor(() =>
            expect(document.documentElement.style.getPropertyValue('--admin-stage-surface')).toBe('#c4007a'),
        );
        expect(mocks.getPublicPlatformBranding).toHaveBeenCalled();
    });

    it('waits for the protected route to admit the document before fetching branding', async () => {
        mocks.protectedRouteReady = false;
        mocks.getPublicTenantData.mockResolvedValue({ theming: { favicon: PLATFORM_ICON } });
        window.history.replaceState({}, '', '/admin/');

        await act(async () => {
            render(<AdminApp />);
        });

        expect(mocks.apiServerSettings).toHaveBeenCalledTimes(1);
        expect(mocks.getPublicTenantData).not.toHaveBeenCalled();
        expect(iconHrefs()).toEqual(['/admin/favicon.ico', '/admin/favicon-32x32.png']);
    });

    describe('protected profile display on reload', () => {
        const issueTokens = (sub: string, sid: string) => {
            const claims = {
                iss: 'https://example.test/realms/admin',
                sub,
                sid,
                realm_access: { roles: [UserRole.TenantAdmin] },
            };
            const token = `header.${btoa(JSON.stringify(claims))}.fixture`;
            expect(setSessionTokens(token, token)).toBe(true);
        };
        const selection = () => screen.findByLabelText('profile appearance');

        beforeEach(() => {
            window.sessionStorage.clear();
            mocks.getPublicTenantData.mockResolvedValue({});
            window.history.replaceState({}, '', routePathNames.userProfile);
        });
        afterEach(() => {
            clearSessionTokens();
            window.sessionStorage.clear();
        });

        it('restores the same login on remount and resets for another account or session', async () => {
            issueTokens('admin-a', 'session-a');
            const first = render(<AdminApp />);
            expect(await selection()).toHaveTextContent('system standard 1');
            await userEvent.click(screen.getByRole('button', { name: 'Set profile appearance' }));
            expect(await selection()).toHaveTextContent('dark high 2');
            first.unmount();
            clearSessionTokens();

            issueTokens('admin-a', 'session-a');
            const reloaded = render(<AdminApp />);
            expect(await selection()).toHaveTextContent('dark high 2');

            issueTokens('admin-b', 'session-a');
            reloaded.rerender(<AdminApp />);
            expect(await selection()).toHaveTextContent('system standard 1');
            await userEvent.click(screen.getByRole('button', { name: 'Set profile appearance' }));

            issueTokens('admin-b', 'session-b');
            reloaded.rerender(<AdminApp />);
            expect(await selection()).toHaveTextContent('system standard 1');
        });
    });

    describe('tenant legal settings deep link', () => {
        const tenantLegalPath = '/admin/theme-settings/legal';
        const agencyAdminRoles = [UserRole.RestrictedAgencyAdmin, UserRole.UserAdmin];

        const open = (path: string, roles: UserRole[]) => {
            setStoryAuth(roles, 2);
            window.history.pushState({}, '', path);
            render(<AdminApp />);
        };

        beforeEach(() => mocks.getPublicTenantData.mockResolvedValue({}));
        afterEach(clearSessionTokens);

        it('renders the existing denial page for an agency-only admin', async () => {
            open(tenantLegalPath, agencyAdminRoles);

            expect(
                await screen.findByRole('heading', {
                    name: i18next.t('errorPages.accessDenied.title'),
                }),
            ).toBeInTheDocument();
            expect(window.location.pathname).toBe('/admin/access-denied');
            expect(screen.queryByRole('heading', { name: 'Tenant legal editor' })).not.toBeInTheDocument();
        });

        it.each(
            [[UserRole.TenantAdmin], [UserRole.SingleTenantAdmin], [UserRole.TenantAdmin, ...agencyAdminRoles]].map(
                (roles) => ({ roles }),
            ),
        )('keeps tenant legal settings open for $roles', async ({ roles }) => {
            open(tenantLegalPath, roles);

            expect(await screen.findByRole('heading', { name: 'Tenant legal editor' })).toBeInTheDocument();
            expect(window.location.pathname).toBe(tenantLegalPath);
        });

        it('keeps the agency legal route open for an agency-only admin', async () => {
            const agencyLegalPath = '/admin/agency/3/legal-settings';
            open(agencyLegalPath, agencyAdminRoles);

            expect(await screen.findByRole('heading', { name: 'Agency editor' })).toBeInTheDocument();
            expect(window.location.pathname).toBe(agencyLegalPath);
        });
    });
});
