import i18next from 'i18next';
import { FETCH_ERRORS } from '../api/fetchData';
import { snackbar } from '../components/Snackbar/snackbarStore';
import { extractApiReasonMessage } from './extractApiErrorMessage';

/** Why a save did not happen, as far as the person can act on it. */
export type SaveFailureCause = 'noAccess' | 'rejected' | 'unreachable';

const CODE_CAUSES = new Map<string, SaveFailureCause>([
    [FETCH_ERRORS.FORBIDDEN, 'noAccess'],
    [FETCH_ERRORS.NOT_ALLOWED, 'noAccess'],
    [FETCH_ERRORS.UNAUTHORIZED, 'noAccess'],
    [FETCH_ERRORS.BAD_REQUEST, 'rejected'],
    [FETCH_ERRORS.CONFLICT, 'rejected'],
    [FETCH_ERRORS.NO_MATCH, 'rejected'],
    [FETCH_ERRORS.PRECONDITION_FAILED, 'rejected'],
    [FETCH_ERRORS.TIMEOUT, 'unreachable'],
    [FETCH_ERRORS.SERVICE_UNAVAILABLE, 'unreachable'],
    // The read that every Träger save starts with failed, so nothing was written.
    ['TENANT_READ_FAILED', 'unreachable'],
]);

const statusCause = (status: number): SaveFailureCause | null => {
    if (status === 401 || status === 403) return 'noAccess';
    if (status >= 500) return 'unreachable';
    return status >= 400 ? 'rejected' : null;
};

/** `null` when the error says nothing about the cause. */
export const saveFailureCause = (cause: unknown): SaveFailureCause | null => {
    if (cause instanceof Response) return statusCause(cause.status);
    if (!(cause instanceof Error)) return null;
    // `fetch` rejects with a TypeError when the request never reached a server.
    if (cause instanceof TypeError) return 'unreachable';
    if ('status' in cause && cause.status) return statusCause(Number(cause.status));
    const fromMessage = /^API call error: (\d{3})/.exec(cause.message)?.[1];
    return fromMessage ? statusCause(Number(fromMessage)) : CODE_CAUSES.get(cause.message) ?? null;
};

export const saveFailureKey = (cause: unknown): string => {
    const failure = saveFailureCause(cause);
    return failure ? `message.error.save.${failure}` : 'message.error.default';
};

/** A translated sentence: the server's known reason if it named one, else the cause. */
export const saveFailureMessage = (cause: unknown, fallbackKey = saveFailureKey(cause)): Promise<string> => {
    // `fetchData` keeps the X-Reason on the errors it has already turned into a code.
    if (cause instanceof Object && 'reason' in cause && cause.reason) {
        return Promise.resolve(String(i18next.t([`message.error.${cause.reason}`, fallbackKey])));
    }
    // Anything that is neither carries no response to read a reason from.
    const readable = cause instanceof Response || cause instanceof Error ? cause : new Error();
    return extractApiReasonMessage(readable, fallbackKey);
};

/** The one message of a failed save. It stays until closed; the caller keeps the entered values. */
export const reportSaveFailure = async (cause: unknown, fallbackKey?: string): Promise<void> => {
    snackbar.error({
        message: String(i18next.t('message.error.save.title')),
        description: await saveFailureMessage(cause, fallbackKey),
    });
};
