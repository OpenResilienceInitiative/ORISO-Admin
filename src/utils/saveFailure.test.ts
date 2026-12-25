import { describe, expect, it } from 'vite-plus/test';
import { FETCH_ERRORS } from '../api/fetchData';
import { saveFailureKey } from './saveFailure';

describe('saveFailureKey', () => {
    it.each([
        ['403', new Response(null, { status: 403 }), 'message.error.save.noAccess'],
        ['FORBIDDEN', new Error(FETCH_ERRORS.FORBIDDEN), 'message.error.save.noAccess'],
        ['400 code', new Error(FETCH_ERRORS.BAD_REQUEST), 'message.error.save.rejected'],
        [
            'CATCH_ALL with 400',
            Object.assign(new Error(FETCH_ERRORS.CATCH_ALL), { status: 400 }),
            'message.error.save.rejected',
        ],
        ['502', new Error('API call error: 502 Bad Gateway'), 'message.error.save.unreachable'],
        ['timeout', new Error(FETCH_ERRORS.TIMEOUT), 'message.error.save.unreachable'],
        ['network', new TypeError('Failed to fetch'), 'message.error.save.unreachable'],
        ['anything else', new Error('boom'), 'message.error.default'],
    ])('%s', (_name, error, key) => {
        expect(saveFailureKey(error)).toBe(key);
    });
});
