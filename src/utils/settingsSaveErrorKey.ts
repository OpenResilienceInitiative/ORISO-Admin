import { FETCH_ERRORS } from '../api/fetchData';

/**
 * The translation key for a failed settings save. fetchData rejects with an Error whose message is
 * a FETCH_ERRORS code, or with the raw Response. Each store keeps its own texts under
 * `<prefix>.error.{conflict,invalid,forbidden,generic}`.
 */
export const settingsSaveErrorKey = (prefix: string, error: Error | Response) => {
    if (!(error instanceof Error)) return `${prefix}.error.generic`;
    if (error.message === FETCH_ERRORS.CONFLICT) return `${prefix}.error.conflict`;
    if (error.message === FETCH_ERRORS.BAD_REQUEST) return `${prefix}.error.invalid`;
    if (error.message === FETCH_ERRORS.FORBIDDEN) return `${prefix}.error.forbidden`;
    return `${prefix}.error.generic`;
};
