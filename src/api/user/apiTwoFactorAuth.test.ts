import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { FETCH_ERRORS, FETCH_METHODS } from '../fetchData';
import { twoFactorAuth, twoFactorAuthAppEmail } from '../../appConfig';
import { apiDeleteTwoFactorAuth, apiPostTwoFactorAuthEmailWithCode } from './apiTwoFactorAuth';

const mocks = vi.hoisted(() => ({
    fetchData: vi.fn(),
}));

vi.mock('../fetchData', async () => {
    const actual = await vi.importActual<typeof import('../fetchData')>('../fetchData');
    return { ...actual, fetchData: mocks.fetchData };
});

describe('two-factor API (Admin#940)', () => {
    beforeEach(() => {
        mocks.fetchData.mockReset();
    });

    it('removes the factor only with the password and the current code in the body', async () => {
        mocks.fetchData.mockResolvedValueOnce(new Response(null, { status: 200 }));

        await expect(apiDeleteTwoFactorAuth({ password: 'placeholder', otp: '123456' })).resolves.toBe('removed');
        expect(mocks.fetchData).toHaveBeenCalledWith(
            expect.objectContaining({
                url: twoFactorAuth,
                method: FETCH_METHODS.DELETE,
                bodyData: JSON.stringify({ password: 'placeholder', otp: '123456' }),
                responseHandling: [FETCH_ERRORS.BAD_REQUEST, FETCH_ERRORS.CATCH_ALL_SILENT],
            }),
        );
    });

    it('reports a sent code when the user service answers 202 for an e-mail factor', async () => {
        mocks.fetchData.mockResolvedValueOnce(new Response(null, { status: 202 }));

        await expect(apiDeleteTwoFactorAuth({ password: 'placeholder', otp: '' })).resolves.toBe('code-sent');
    });

    it('sends the e-mail setup code in the body, never in the URL', async () => {
        mocks.fetchData.mockResolvedValueOnce(new Response(null, { status: 204 }));

        await apiPostTwoFactorAuthEmailWithCode('654321');
        const [{ url, method, bodyData }] = mocks.fetchData.mock.calls[0];
        expect(url).toBe(`${twoFactorAuthAppEmail}/validate`);
        expect(url).not.toContain('654321');
        expect(method).toBe(FETCH_METHODS.POST);
        expect(bodyData).toBe(JSON.stringify({ tan: '654321' }));
    });
});
