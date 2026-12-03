// React 19 removed ReactDOM.render/unmountComponentAtNode, which antd v5's static
// message/notification/Modal APIs rely on. Without this official patch those static
// calls silently no-op (toasts/alerts never appear). Must run before any antd usage.
import '@ant-design/v5-patch-for-react-19';
import { useEffect, useState, type JSX } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter as Router, Routes, Route, Outlet } from 'react-router-dom';
import { App as AntdApp, ConfigProvider } from 'antd';
import { Locale } from 'antd/lib/locale';
import de_DE from 'antd/es/locale/de_DE';
import en_GB from 'antd/es/locale/en_GB';
import { App } from './App';
import routePathNames from './appConfig';
import { queryClient } from './constants/client';
import { Login } from './pages/Login/Login';
import { Error404 } from './pages/Error404';
import { ProtectedRoute } from './router/ProtectedRoute';
import i18n from './i18n';
import { Imprint } from './pages/Imprint';
import { Privacy } from './pages/Privacy';
import { AdminEmpty } from './components/AdminEmpty';
import { useAppConfigContext, UseAppConfigProvider } from './context/useAppConfig';
import { apiServerSettings } from './api/settings/apiServerSettings';
import { Initialization } from './components/Layout/Initialization';
import { AccessDenied } from './pages/ErrorPages/AccessDenied';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DEFAULT_LANGUAGE, normalizeLanguage } from './utils/language';
import { buildAdminAntdTheme, type AdminAntdThemeOptions } from './theme/antdM3Theme';
import { PasswordResetRequestPage } from './pages/PasswordReset/PasswordResetRequestPage';
import { PasswordResetConfirmPage } from './pages/PasswordReset/PasswordResetConfirmPage';
import { TenantAdminOnboardingPage } from './pages/TenantOnboarding/TenantAdminOnboardingPage';
import { CounsellorOnboardingPage } from './pages/CounsellorOnboarding/CounsellorOnboardingPage';
import { TenantFavicon } from './components/TenantFavicon/TenantFavicon';
import { AdminDisplayProvider, useAdminDisplay } from './context/AdminDisplayContext';
import { usePlatformBranding } from './hooks/usePlatformBranding.hook';
import { useAdminTheme } from './hooks/useAdminTheme.hook';
import { getAdminDisplaySessionScope } from './api/auth/adminDisplaySessionScope';
import { readSeeds, type ThemingSeedFields } from './utils/themeSeeds';
import { SnackbarHost } from './components/Snackbar';
import { OrisoMuiThemeProvider } from './theme/OrisoMuiThemeProvider';

interface LangMap {
    [key: string]: Locale;
}

const myLanguages: LangMap = {
    de: de_DE,
    en: en_GB,
};

const AppSettingsWrapper = ({ children }: { children: JSX.Element }): JSX.Element => {
    const [loaded, setLoaded] = useState(false);

    const { settings, setServerSettings } = useAppConfigContext();
    useEffect(() => {
        if (settings.useApiClusterSettings) {
            apiServerSettings()
                .then(setServerSettings)
                .finally(() => setLoaded(true));
        } else {
            setLoaded(true);
        }
    }, []);

    return loaded ? children : <Initialization />;
};

export const LanguageAwareConfigProvider = ({
    children,
    appearance,
}: {
    children: JSX.Element;
    appearance?: AdminAntdThemeOptions;
}) => {
    const [language, setLanguage] = useState(() => normalizeLanguage(i18n.language) || DEFAULT_LANGUAGE);

    useEffect(() => {
        const handleLanguageChanged = (nextLanguage: string) => {
            setLanguage(normalizeLanguage(nextLanguage) || DEFAULT_LANGUAGE);
        };

        i18n.on('languageChanged', handleLanguageChanged);
        return () => {
            i18n.off('languageChanged', handleLanguageChanged);
        };
    }, []);

    // One empty state for the whole admin: antd asks for it once here, so every
    // table, list and select that runs out of data shows the ORISO graphic
    // instead of antd's stock tray drawing.
    return (
        <ConfigProvider
            locale={myLanguages[language]}
            theme={buildAdminAntdTheme(appearance)}
            renderEmpty={() => <AdminEmpty />}
        >
            <AntdApp component={false}>
                {children}
                <SnackbarHost />
            </AntdApp>
        </ConfigProvider>
    );
};

const PersonalAdminTheme = ({ children, theming }: { children: JSX.Element; theming?: ThemingSeedFields | null }) => {
    const display = useAdminDisplay();
    const theme = buildAdminAntdTheme({
        scheme: display?.scheme,
        textScale: display?.textScale,
        contrast: display?.contrast,
        // The tenant's validated seeds in every contrast. Standard contrast used to pass none, so antd drew
        // its primary (icons, active tabs, focus) in the platform red #a5000a under any brand (ORISO-Admin#1685).
        seeds: display?.seeds ?? readSeeds(theming),
    });

    // The inner AntdApp makes App.useApp() (modal.confirm, message, notification) render its holders inside
    // this provider, so confirm dialogs follow the personal scheme, text size and contrast too.
    // MUI follows the same scheme: one provider for the whole Admin, so a control rendered without its own
    // provider no longer falls back to MUI's light default and blue #1976d2 (ORISO-Admin#1685).
    return (
        <ConfigProvider theme={theme}>
            <OrisoMuiThemeProvider>
                <AntdApp component={false}>{children}</AntdApp>
            </OrisoMuiThemeProvider>
        </ConfigProvider>
    );
};

export const AdminDisplayBoundary = ({
    children,
    theming,
    isReady,
    sessionScope = null,
}: {
    children: JSX.Element;
    theming?: ThemingSeedFields | null;
    isReady?: boolean;
    sessionScope?: string | null;
}) => {
    return (
        <AdminDisplayProvider key={sessionScope} theming={theming} isReady={isReady} sessionScope={sessionScope}>
            <PersonalAdminTheme theming={theming}>{children}</PersonalAdminTheme>
        </AdminDisplayProvider>
    );
};

const ProtectedAdmin = () => {
    // The whole Admin inherits the platform colour (ORISO-TenantService#416), falling back to the
    // tenant lookup it always used.
    const branding = usePlatformBranding();
    return (
        <>
            <TenantFavicon />
            <AdminDisplayBoundary
                theming={branding.theming}
                isReady={branding.isReady}
                sessionScope={getAdminDisplaySessionScope()}
            >
                <App />
            </AdminDisplayBoundary>
        </>
    );
};

const PublicAdminLayout = () => {
    // The sign-in stage shares `--admin-stage-surface` with the sidebar, so the public pages are painted in the
    // same platform colour. Light and standard contrast: personal display settings need a signed-in account.
    const branding = usePlatformBranding();
    useAdminTheme(branding.theming, branding.isReady);
    return (
        <>
            <TenantFavicon />
            <Outlet />
        </>
    );
};

/**
 * The admin's provider + route composition, extracted from `index.tsx` so it can
 * be rendered in tests. `index.tsx` keeps the module-level side effects
 * (observability bootstrap, `createRoot`).
 */
export const AdminApp = () => (
    <ErrorBoundary scope="app">
        <QueryClientProvider client={queryClient}>
            <UseAppConfigProvider>
                <LanguageAwareConfigProvider>
                    <AppSettingsWrapper>
                        <Router>
                            <Routes>
                                <Route element={<PublicAdminLayout />}>
                                    <Route path={routePathNames.login} element={<Login />} />
                                    <Route path={routePathNames.passwordReset} element={<PasswordResetRequestPage />} />
                                    <Route
                                        path={routePathNames.passwordResetConfirm}
                                        element={<PasswordResetConfirmPage />}
                                    />
                                    {/* Public tenant-admin onboarding (TEN-INV U8, #571): reached
                                        from the emailed invite link {base}/{rawToken}. */}
                                    <Route
                                        path={`${routePathNames.tenantOnboarding}/:token`}
                                        element={<TenantAdminOnboardingPage />}
                                    />
                                    <Route
                                        path={routePathNames.tenantOnboarding}
                                        element={<TenantAdminOnboardingPage />}
                                    />
                                    {/* Public counsellor onboarding wizard (#997): reached from the
                                        emailed counsellor invite link {base}/{rawToken}. */}
                                    <Route
                                        path={`${routePathNames.counsellorOnboarding}/:token`}
                                        element={<CounsellorOnboardingPage />}
                                    />
                                    <Route
                                        path={routePathNames.counsellorOnboarding}
                                        element={<CounsellorOnboardingPage />}
                                    />
                                    <Route path="/admin/404" element={<Error404 />} />
                                    <Route path="/admin/access-denied" element={<AccessDenied />} />

                                    <Route path={routePathNames.imprint} element={<Imprint />} />
                                    <Route path={routePathNames.privacy} element={<Privacy />} />
                                </Route>

                                {/* put protected routes at the end to act as a wildcard route fetcher */}
                                <Route
                                    path="*"
                                    element={
                                        <ProtectedRoute>
                                            <ProtectedAdmin />
                                        </ProtectedRoute>
                                    }
                                />
                            </Routes>
                        </Router>
                    </AppSettingsWrapper>
                </LanguageAwareConfigProvider>
            </UseAppConfigProvider>
        </QueryClientProvider>
    </ErrorBoundary>
);

export default AdminApp;
