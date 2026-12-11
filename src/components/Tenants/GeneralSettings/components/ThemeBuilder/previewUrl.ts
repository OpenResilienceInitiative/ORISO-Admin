import { normalizeHexColor } from '../../../../../utils/colorContrastRating';
import { getAccentDark, getAccentLight, getSignal, isGreyWarmth, TenantSeeds } from '../../../../../utils/themeSeeds';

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
const normalisePath = (path: string): string => path.replace(/\/+$/, '');

const isAppBase = (appBaseUrl: string, adminBasePath: string): boolean => {
    if (!/^https?:\/\/.+/i.test(appBaseUrl)) {
        return false;
    }
    try {
        const url = new URL(appBaseUrl);
        if (url.origin !== window.location.origin) {
            return true;
        }
        // Same origin: only when the Admin lives under its own path, and the base is not inside it.
        const adminPath = normalisePath(adminBasePath);
        const path = normalisePath(url.pathname);
        return adminPath !== '' && path !== adminPath && !path.startsWith(`${adminPath}/`);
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

// Second-level labels under a country code that are public suffixes themselves (co.uk, com.au,
// gv.at …): the shortened domain keeps one more label there, so it is never a bare suffix.
const SECOND_LEVEL_SUFFIX = /^(ac|co|com|edu|gov|gv|net|or|org)$/;

/**
 * The host as the framed iPhone's Safari shows it: no `www.`, no subdomains, so it fits one line
 * (ORISO-Frontend#2926). Local hosts and IP addresses stay as they are; '' when there is no valid URL.
 */
export const previewAddress = (appBaseUrl: string): PreviewAddress => {
    let url: URL;
    try {
        url = new URL(appBaseUrl.trim());
    } catch {
        return { shown: '', full: '' };
    }
    const hostname = url.hostname.replace(/\.$/, '');
    const { port } = url;
    const full = port ? `${hostname}:${port}` : hostname;
    if (!hostname.includes('.') || IPV4.test(hostname) || hostname.startsWith('[')) {
        return { shown: full, full };
    }
    const labels = hostname.split('.');
    const [secondLevel = '', topLevel = ''] = labels.slice(-2);
    const keep = labels.length > 2 && topLevel.length === 2 && SECOND_LEVEL_SUFFIX.test(secondLevel) ? 3 : 2;
    const domain = labels.slice(-keep).join('.');
    return { shown: port ? `${domain}:${port}` : domain, full };
};

/**
 * Builds the preview URL for the sandboxed app iframe: the auth-free
 * /theme-demo route (real session list + chat room with mock content)
 * plus the draft seeds as bare 6-digit hex params and the grey warmth
 * as an integer (mirrored by readPreviewSeeds in ORISO-Frontend, which
 * validates strictly).
 */
export const buildPreviewUrl = (
    rawAppBaseUrl: string,
    seeds: TenantSeeds,
    adminBasePath: string = import.meta.env.BASE_URL ?? '/admin/',
): string | null => {
    const appBaseUrl = rawAppBaseUrl?.trim() ?? '';
    if (!appBaseUrl || !isAppBase(appBaseUrl, adminBasePath)) {
        return null;
    }
    // A 3-digit shorthand is a complete colour (the picker saves it as given): expand it, so the phone
    // shows what will be saved.
    const bare = (value?: string) => normalizeHexColor(value)?.slice(1);
    const primary = bare(getAccentDark(seeds));
    if (!primary) {
        return null;
    }
    const params = new URLSearchParams({ themePreviewPrimary: primary });
    const accent = bare(getAccentLight(seeds));
    const signal = bare(getSignal(seeds));
    if (accent) {
        params.set('themePreviewAccent', accent);
    }
    if (signal) {
        params.set('themePreviewSignal', signal);
    }
    // ORISO-Frontend#2981 reads it strictly (^-?\d{1,2}$, −12 … +12); unset keeps today's palette.
    if (isGreyWarmth(seeds.greyWarmth)) {
        params.set('themePreviewWarmth', String(seeds.greyWarmth));
    }
    return `${appBaseUrl.replace(/\/$/, '')}/theme-demo?${params.toString()}`;
};
