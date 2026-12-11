import { getAccentDark, getAccentLight, getSignal, TenantSeeds } from '../../../../../utils/themeSeeds';

/**
 * The base must be an absolute http(s) app URL. A blank or relative base is no app at all, and the
 * Admin's own /admin path would only frame the Admin in itself.
 *
 * The app's own origin is allowed (ORISO-Frontend#2926). On a single-domain install (Dev, Staging:
 * Admin under /admin, app at /) `runtimeConfig` falls back to that origin, and the app only lets its
 * own origin frame /theme-demo (`frame-ancestors 'self'`). There the app already shares cookies and
 * storage with the Admin in every normal tab, so embedding our own /theme-demo grants nothing new.
 * Refusing it left the preview empty on every install.
 */
const isAppBase = (appBaseUrl: string): boolean => {
    const trimmed = appBaseUrl.trim();
    if (!/^https?:\/\/.+/i.test(trimmed)) {
        return false;
    }
    try {
        const url = new URL(trimmed);
        const path = url.pathname.replace(/\/+$/, '');
        return !(url.origin === window.location.origin && (path === '/admin' || path.startsWith('/admin/')));
    } catch {
        return false;
    }
};

/** What the mock-up address bar shows, and the full host for its tooltip. */
export interface PreviewAddress {
    shown: string;
    full: string;
}

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * The host as the framed iPhone's Safari shows it: no `www.`, no subdomains, so it fits one line
 * (ORISO-Frontend#2926). Local hosts and IP addresses stay as they are; '' when there is no valid URL.
 */
export const previewAddress = (appBaseUrl: string): PreviewAddress => {
    let url: URL;
    try {
        url = new URL(appBaseUrl);
    } catch {
        return { shown: '', full: '' };
    }
    const full = url.host;
    const { hostname, port } = url;
    if (!hostname.includes('.') || IPV4.test(hostname) || hostname.startsWith('[')) {
        return { shown: full, full };
    }
    const domain = hostname.split('.').slice(-2).join('.');
    return { shown: port ? `${domain}:${port}` : domain, full };
};

/**
 * Builds the preview URL for the sandboxed app iframe: the auth-free
 * /theme-demo route (real session list + chat room with mock content)
 * plus the draft seeds as bare 6-digit hex params (mirrored by
 * readPreviewSeeds in ORISO-Frontend, which validates strictly and
 * applies colours only).
 */
export const buildPreviewUrl = (appBaseUrl: string, seeds: TenantSeeds): string | null => {
    if (!appBaseUrl || !isAppBase(appBaseUrl)) {
        return null;
    }
    const bare = (value?: string) => value?.replace(/^#/, '').toLowerCase();
    const primary = bare(getAccentDark(seeds));
    if (!primary || !/^[0-9a-f]{6}$/.test(primary)) {
        return null;
    }
    const params = new URLSearchParams({ themePreviewPrimary: primary });
    const accent = bare(getAccentLight(seeds));
    const signal = bare(getSignal(seeds));
    if (accent && /^[0-9a-f]{6}$/.test(accent)) {
        params.set('themePreviewAccent', accent);
    }
    if (signal && /^[0-9a-f]{6}$/.test(signal)) {
        params.set('themePreviewSignal', signal);
    }
    return `${appBaseUrl.replace(/\/$/, '')}/theme-demo?${params.toString()}`;
};
