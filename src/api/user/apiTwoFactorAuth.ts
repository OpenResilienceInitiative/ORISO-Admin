import { twoFactorAuthApp, twoFactorAuthAppEmail, userDataEndpoint, twoFactorAuth } from '../../appConfig';
import { fetchData, FETCH_ERRORS, FETCH_METHODS } from '../fetchData';

export const apiPutTwoFactorAuthApp = async (body: { secret: string; otp: string }): Promise<any> => {
    const url = twoFactorAuthApp;

    return fetchData({
        url,
        method: FETCH_METHODS.PUT,
        bodyData: JSON.stringify(body),
        responseHandling: [FETCH_ERRORS.BAD_REQUEST],
    });
};

export const apiPutTwoFactorAuthEmail = async (email: string): Promise<any> => {
    const url = twoFactorAuthAppEmail;

    return fetchData({
        url,
        method: FETCH_METHODS.PUT,
        bodyData: JSON.stringify({ email }),
        responseHandling: [FETCH_ERRORS.BAD_REQUEST, FETCH_ERRORS.PRECONDITION_FAILED],
    });
};

export const apiPatchTwoFactorAuthEncourage = async (isToEncourage: boolean): Promise<any> => {
    const url = userDataEndpoint;

    return fetchData({
        url,
        method: FETCH_METHODS.PATCH,
        bodyData: JSON.stringify({ encourage2fa: isToEncourage }),
        responseHandling: [FETCH_ERRORS.BAD_REQUEST],
    });
};

/** The code travels in the body, so it never ends up in a URL or an access log (Admin#940). */
export const apiPostTwoFactorAuthEmailWithCode = async (code: string): Promise<any> => {
    const url = `${twoFactorAuthAppEmail}/validate`;

    return fetchData({
        url,
        method: FETCH_METHODS.POST,
        bodyData: JSON.stringify({ tan: code }),
        responseHandling: [FETCH_ERRORS.BAD_REQUEST],
    });
};

/** `removed`: the factor is gone. `code-sent`: e-mail factor, a code went out; repeat with it. */
export type TwoFactorDeleteResult = 'removed' | 'code-sent';

/**
 * Removing the second factor needs the password and a code of the active factor (Admin#940).
 * Rejects with `Error(BAD_REQUEST)` for a wrong password or code, and with the raw response
 * for anything else, e.g. 429 when too many codes were tried.
 */
export const apiDeleteTwoFactorAuth = async (body: {
    password: string;
    otp: string;
}): Promise<TwoFactorDeleteResult> => {
    const response: unknown = await fetchData({
        url: twoFactorAuth,
        method: FETCH_METHODS.DELETE,
        bodyData: JSON.stringify(body),
        responseHandling: [FETCH_ERRORS.BAD_REQUEST, FETCH_ERRORS.CATCH_ALL_SILENT],
    });
    return response instanceof Response && response.status === 202 ? 'code-sent' : 'removed';
};
