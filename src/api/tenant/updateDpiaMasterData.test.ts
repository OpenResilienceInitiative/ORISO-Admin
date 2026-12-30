import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { updateDpiaMasterData } from './updateDpiaMasterData';

vi.mock('../auth/auth', () => ({ getAccessTokenForRequests: () => 'test-token', tryRefreshAccessToken: vi.fn() }));
vi.mock('../auth/logout', () => ({ default: vi.fn() }));
vi.mock('../../utils/generateCsrfToken', () => ({ default: () => 'test-csrf' }));
vi.mock('../../appConfig', () => ({
    CSRF_WHITELIST_HEADER: undefined,
    tenantAdminEndpoint: 'https://api.test/service/tenantadmin',
}));

afterEach(() => vi.unstubAllGlobals());

describe('updateDpiaMasterData', () => {
    it('resolves with the stored record, not the raw response, so it can be cached', async () => {
        const stored = { operator: { legalName: 'Test operator' } };
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(stored)));
        await expect(updateDpiaMasterData(stored)).resolves.toEqual(stored);
    });
});
