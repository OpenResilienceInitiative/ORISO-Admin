import { deletionSettingsEndpoint } from '../../appConfig';
import type { DeletionSettings, DeletionSettingsUpdate } from '../../types/DeletionSettings';
import { FETCH_ERRORS, FETCH_METHODS, FETCH_SUCCESS, fetchData } from '../fetchData';

const responseHandling = [
    FETCH_ERRORS.BAD_REQUEST,
    FETCH_ERRORS.CONFLICT,
    FETCH_ERRORS.FORBIDDEN,
    FETCH_ERRORS.CATCH_ALL_SILENT,
];

/** Every admin role may read (ADR-049 D4). */
export const getDeletionSettings = () =>
    // SAFETY: fetchData resolves to the parsed body, which the endpoint defines as DeletionSettings; handled errors reject.
    fetchData({
        url: deletionSettingsEndpoint,
        method: FETCH_METHODS.GET,
        skipAuth: false,
        responseHandling,
    }) as Promise<DeletionSettings>;

/** Platform admins only: 400 out of range, 403 for other roles, 409 when a value changed since it was read. */
export const updateDeletionSettings = (update: DeletionSettingsUpdate) =>
    // SAFETY: with FETCH_SUCCESS.CONTENT fetchData resolves to the parsed body, the confirmed DeletionSettings.
    fetchData({
        url: deletionSettingsEndpoint,
        method: FETCH_METHODS.PUT,
        skipAuth: false,
        bodyData: JSON.stringify(update),
        responseHandling: [...responseHandling, FETCH_SUCCESS.CONTENT],
    }) as Promise<DeletionSettings>;
