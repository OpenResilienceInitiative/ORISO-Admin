import i18next from 'i18next';
import { FETCH_ERRORS } from '../api/fetchData';
import { snackbar } from '../components/Snackbar/snackbarStore';
import { extractApiReasonMessage } from './extractApiErrorMessage';

/** Why a save did not happen, as far as the person can act on it. */
export type SaveFailureCause = 'noAccess' | 'rejected' | 'unreachable';

const CODE_CAUSES: Record<string, SaveFailureCause> = {
    [FETCH_ERRORS.FORBIDDEN]: 'noAccess',
    [FETCH_ERRORS.NOT_ALLOWED]: 'noAccess',
    [FETCH_ERRORS.UNAUTHORIZED]: 'noAccess',
    [FETCH_ERRORS.BAD_REQUEST]: 'rejected',
    [FETCH_ERRORS.CONFLICT]: 'rejected',
    [FETCH_ERRORS.NO_MATCH]: 'rejected',
    [FETCH_ERRORS.PRECONDITION_FAILED]: 'rejected',
    [FETCH_ERRORS.TIMEOUT]: 'unreachable',
    [FETCH_ERRORS.SERVICE_UNAVAILABLE]: 'unreachable',
    // The read that every Träger save starts with failed, so nothing was written.
    TENANT_READ_FAILED: 'unreachable',
};

const statusCause = (status: number): SaveFailureCause | null => {
    if (status === 401 || status === 403) return 'noAccess';
    if (status >= 500) return 'unreachable';
    return status >= 400 ? 'rejected' : null;
};

/** `null` when the error says nothing about the cause. */
export const saveFailureCause = (error: unknown): SaveFailureCause | null => {
    if (error instanceof Response) return statusCause(error.status);
    if (!(error instanceof Error)) return null;
    // `fetch` rejects with a TypeError when the request never reached a server.
    if (error instanceof TypeError) return 'unreachable';
    const { status } = error as Error & { status?: number };
    if (status) return statusCause(status);
    const fromMessage = /^API call error: (\d{3})/.exec(error.message)?.[1];
    return fromMessage ? statusCause(Number(fromMessage)) : CODE_CAUSES[error.message] ?? null;
};

export const saveFailureKey = (error: unknown): string => {
    const cause = saveFailureCause(error);
    return cause ? `message.error.save.${cause}` : 'message.error.default';
};

/** A translated sentence: the server's known reason if it named one, else the cause. */
export const saveFailureMessage = (error: unknown, fallbackKey = saveFailureKey(error)): Promise<string> => {
    // `fetchData` keeps the X-Reason on the errors it has already turned into a code.
    const { reason } = (error ?? {}) as { reason?: string };
    if (reason) return Promise.resolve(i18next.t([`message.error.${reason}`, fallbackKey]) as string);
    return extractApiReasonMessage(error as Error | Response, fallbackKey);
};

/** The one message of a failed save. It stays until closed; the caller keeps the entered values. */
export const reportSaveFailure = async (error: unknown, fallbackKey?: string): Promise<void> => {
    snackbar.error({
        message: i18next.t('message.error.save.title') as string,
        description: await saveFailureMessage(error, fallbackKey),
    });
};
