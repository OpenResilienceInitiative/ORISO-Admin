import { tenantAdminEndpoint } from '../../appConfig';
import {
    TranslateRequest,
    TranslateResponse,
    TranslationKeyTestResult,
    TranslationKeys,
    TranslationProvider,
} from '../../types/translation';
import { FETCH_ERRORS, FETCH_METHODS, FETCH_SUCCESS, fetchData } from '../fetchData';

/**
 * Error of the translation endpoints, carrying the backend's `errorCode`
 * ({errorCode, provider, message}) so the UI can show a human message instead
 * of a raw code (see utils/translationErrors.ts).
 */
export class TranslationApiError extends Error {
    errorCode?: string;

    provider?: string;

    constructor(errorCode?: string, provider?: string, message?: string) {
        super(message || errorCode || 'TRANSLATION_FAILED');
        this.errorCode = errorCode;
        this.provider = provider;
        // Set the prototype explicitly so `instanceof` works after transpilation.
        Object.setPrototypeOf(this, TranslationApiError.prototype);
    }
}

/**
 * Turns a silent fetch rejection into a TranslationApiError. The endpoints answer
 * errors with a JSON body `{errorCode, provider, message}`; anything else (network
 * failure, unexpected shape) becomes a TranslationApiError without a code so the
 * UI falls back to its generic message.
 */
const toTranslationApiError = async (rejection: unknown): Promise<TranslationApiError> => {
    if (rejection instanceof Error && rejection.message === FETCH_ERRORS.TIMEOUT) {
        return new TranslationApiError('TRANSLATION_TIMEOUT');
    }
    const maybeResponse = rejection as { json?: () => Promise<any>; status?: number };
    // A gateway timeout comes from the ingress, not the tenant service, and has no JSON body.
    if (maybeResponse?.status === 504) {
        return new TranslationApiError('TRANSLATION_TIMEOUT');
    }
    if (maybeResponse && typeof maybeResponse.json === 'function') {
        try {
            const body = await maybeResponse.json();
            return new TranslationApiError(body?.errorCode, body?.provider, body?.message);
        } catch {
            return new TranslationApiError();
        }
    }
    return new TranslationApiError();
};

/** Masked API keys per provider (superadmin only). */
export const getTranslationKeys = (): Promise<TranslationKeys> =>
    fetchData({
        url: `${tenantAdminEndpoint}/translation/keys`,
        method: FETCH_METHODS.GET,
        skipAuth: false,
        responseHandling: [FETCH_ERRORS.CATCH_ALL],
    }) as Promise<TranslationKeys>;

/** Stores the API key of one provider (superadmin only). */
export const setTranslationKey = (provider: TranslationProvider, apiKey: string) =>
    fetchData({
        url: `${tenantAdminEndpoint}/translation/keys/${provider}`,
        method: FETCH_METHODS.PUT,
        skipAuth: false,
        bodyData: JSON.stringify({ apiKey }),
        responseHandling: [FETCH_ERRORS.CATCH_ALL_SILENT],
    }).catch(async (rejection) => {
        throw await toTranslationApiError(rejection);
    });

/**
 * Tests the stored key of one provider with one short live call (superadmin only). Resolves with
 * the provider's reply; a refused key or an empty one rejects with a TranslationApiError.
 */
export const testTranslationKey = (provider: TranslationProvider): Promise<TranslationKeyTestResult> =>
    (
        fetchData({
            url: `${tenantAdminEndpoint}/translation/keys/${provider}/test`,
            method: FETCH_METHODS.POST,
            skipAuth: false,
            responseHandling: [FETCH_ERRORS.CATCH_ALL_SILENT, FETCH_SUCCESS.CONTENT],
        }) as Promise<TranslationKeyTestResult>
    ).catch(async (rejection) => {
        throw await toTranslationApiError(rejection);
    });

/**
 * Client deadline of one translate call. The tenant service translates the target languages
 * of a request one after another, each provider call with a 60 s read timeout, so the shared
 * 30 s fetch default cut long legal texts off mid-request (#1721, HTTP 499 at the ingress).
 * Callers send one target language per request; this leaves room for one slow provider call.
 */
export const TRANSLATE_TIMEOUT_MS = 90_000;

/**
 * Machine-translates the given texts (fieldKey -> HTML) from the source language into
 * the target languages of the request. Errors are surfaced as TranslationApiError with the
 * backend's errorCode (a client timeout as TRANSLATION_TIMEOUT) — no toast is shown here so
 * the calling UI controls the message.
 */
export const translateLegalTexts = (request: TranslateRequest): Promise<TranslateResponse> =>
    (
        fetchData({
            url: `${tenantAdminEndpoint}/translate`,
            method: FETCH_METHODS.POST,
            skipAuth: false,
            bodyData: JSON.stringify(request),
            timeout: TRANSLATE_TIMEOUT_MS,
            responseHandling: [FETCH_ERRORS.CATCH_ALL_SILENT, FETCH_SUCCESS.CONTENT],
        }) as Promise<TranslateResponse>
    ).catch(async (rejection) => {
        throw await toTranslationApiError(rejection);
    });
