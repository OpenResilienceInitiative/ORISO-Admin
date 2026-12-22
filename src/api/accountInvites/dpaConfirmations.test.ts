import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { FETCH_ERRORS, FETCH_METHODS } from '../fetchData';
import { dpaConfirmationsEndpoint, listDpaConfirmations, sendDpaConfirmation } from './dpaConfirmations';

const mocks = vi.hoisted(() => ({ fetchData: vi.fn() }));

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

    it('keeps every failure local, so a 403 never leaves the page', async () => {
        mocks.fetchData.mockResolvedValue([]);
        await listDpaConfirmations([7]);
        await sendDpaConfirmation(3);
        mocks.fetchData.mock.calls.forEach(([request]) =>
            expect(request.responseHandling).toContain(FETCH_ERRORS.LOCAL_FAILURE_WITH_RESPONSE),
        );
    });
});
