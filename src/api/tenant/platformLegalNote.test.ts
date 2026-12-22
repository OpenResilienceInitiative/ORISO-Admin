// @vitest-environment node
// Runs the real fetchData: its default answer to a 403 is a redirect of the whole page.
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { getPlatformLegalNote } from './platformLegalNote';

vi.mock('../auth/auth', () => ({
    getAccessTokenForRequests: () => 'access-token',
    tryRefreshAccessToken: vi.fn(),
}));
vi.mock('../auth/logout', () => ({ default: vi.fn() }));
vi.mock('../../utils/generateCsrfToken', () => ({ default: () => 'csrf-token' }));
vi.mock('../../utils/language', () => ({ DEFAULT_LANGUAGE: 'de', normalizeLanguage: (lang: string) => lang }));
vi.mock('../../appConfig', () => ({
    tenantAdminEndpoint: 'https://api.test/service/tenantadmin',
    CSRF_WHITELIST_HEADER: '',
}));
vi.mock('../transportFeedback', () => ({ captureTransportFeedback: () => vi.fn() }));
vi.mock('i18next', () => ({ default: { resolvedLanguage: 'de', language: 'de', t: (key: unknown) => key } }));

const location = { href: 'https://app.test/admin/settings' };

beforeEach(() => {
    location.href = 'https://app.test/admin/settings';
    vi.stubGlobal('window', { location });
});

afterEach(() => vi.unstubAllGlobals());

// A TenantService without this endpoint denies the unknown path with 403.
it('fails the read in place when an older TenantService answers 403', async () => {
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(null, { status: 403 })),
    );

    await expect(getPlatformLegalNote()).rejects.toThrow('FORBIDDEN');
    expect(location.href).toBe('https://app.test/admin/settings');
});
