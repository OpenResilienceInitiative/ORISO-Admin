import { describe, expect, it } from 'vite-plus/test';
import { extractApiErrorMessage, extractApiErrorMessageOrNull } from './extractApiErrorMessage';

const RAW = 'java.lang.IllegalStateException: internal detail';

describe('server text never reaches the screen', () => {
    it.each([[{ message: RAW }], [{ error: RAW }], [{ errors: { field: RAW } }], [{ reason: 'UNKNOWN_REASON' }]])(
        'ignores %j',
        async (body) => {
            const response = new Response(JSON.stringify(body), { status: 400 });
            expect(await extractApiErrorMessageOrNull(response)).toBeNull();
            expect(String(await extractApiErrorMessage(response))).not.toContain(RAW);
        },
    );
});
