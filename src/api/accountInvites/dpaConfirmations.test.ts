import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { FETCH_METHODS } from '../fetchData';
import { dpaConfirmationsEndpoint, listDpaConfirmations, sendDpaConfirmation } from './dpaConfirmations';

const mocks = vi.hoisted(() => ({ fetchData: vi.fn(), refresh: vi.fn(), logout: vi.fn() }));

vi.mock('../auth/auth', () => ({
    getAccessTokenForRequests: () => 'token',
    tryRefreshAccessToken: mocks.refresh,
}));
vi.mock('../auth/logout', () => ({ default: mocks.logout }));

vi.mock('../fetchData', async () => {
    const actual = await vi.importActual<typeof import('../fetchData')>('../fetchData');
    return { ...actual, fetchData: mocks.fetchData };
});

const call = () => mocks.fetchData.mock.calls[0][0];

// Contract: ORISO-UserService api/useradmin-dpa-confirmations.yaml.
describe('contract confirmation API', () => {
    // Braces: a returned mock would run as the test's teardown.
    beforeEach(() => {
        mocks.fetchData.mockReset();
    });

    it('asks for several Träger at once and reads the send time as UTC', async () => {
        mocks.fetchData.mockResolvedValueOnce([
            { id: 3, tenantId: 7, state: 'SENT', recipientEmail: 'a@example.org', sentAt: '2026-12-01T08:00:00' },
        ]);

        const [confirmation] = await listDpaConfirmations([7, 9]);

        expect(call().url).toBe(`${dpaConfirmationsEndpoint}?tenant_ids=7,9`);
        expect(call().method).toBe(FETCH_METHODS.GET);
        expect(confirmation.sentAt).toBe('2026-12-01T08:00:00Z');
    });

    it('sends to the recorded address unless a new one is given', async () => {
        mocks.fetchData.mockResolvedValue({ id: 3, state: 'SENT' });
        await sendDpaConfirmation(3);
        await sendDpaConfirmation(3, 'new@example.org');

        const [resend, readdress] = mocks.fetchData.mock.calls.map(([request]) => request);
        expect(resend.url).toBe(`${dpaConfirmationsEndpoint}/3/send`);
        expect(resend.method).toBe(FETCH_METHODS.POST);
        expect(JSON.parse(resend.bodyData)).toEqual({});
        expect(JSON.parse(readdress.bodyData)).toEqual({ recipientEmail: 'new@example.org' });
    });

    describe('through the real transport', () => {
        const respond = vi.fn();

        beforeEach(async () => {
            const actual = await vi.importActual<typeof import('../fetchData')>('../fetchData');
            mocks.fetchData.mockImplementation(actual.fetchData);
            mocks.refresh.mockReset().mockResolvedValue(true);
            mocks.logout.mockReset();
            respond.mockReset();
            vi.stubGlobal('fetch', respond);
        });
        afterEach(() => {
            vi.unstubAllGlobals();
        });

        it.each([
            ['reading', () => listDpaConfirmations([7])],
            ['sending', () => sendDpaConfirmation(3)],
        ])('refreshes an expired token and repeats the request when %s', async (_action, request) => {
            respond
                .mockResolvedValueOnce(new Response(null, { status: 401 }))
                .mockResolvedValueOnce(Response.json({ id: 3, state: 'SENT' }));

            await expect(request()).resolves.toMatchObject({ state: 'SENT' });

            expect(mocks.refresh).toHaveBeenCalledTimes(1);
            expect(respond).toHaveBeenCalledTimes(2);
        });

        it.each([400, 403, 404, 409, 502])('hands a %i to the caller without leaving the page', async (status) => {
            const page = window.location.href;
            respond.mockImplementation(async () => new Response(null, { status }));

            await expect(listDpaConfirmations([7])).rejects.toMatchObject({ status });
            await expect(sendDpaConfirmation(3)).rejects.toMatchObject({ status });

            expect(window.location.href).toBe(page);
            expect(mocks.refresh).not.toHaveBeenCalled();
            expect(mocks.logout).not.toHaveBeenCalled();
        });
    });
});
