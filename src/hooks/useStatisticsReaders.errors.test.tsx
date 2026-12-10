import type { ReactNode } from 'react';
import i18next from 'i18next';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { snackbar } from '../components/Snackbar';
import de from '../locales/de/translation.json';
import en from '../locales/en/translation.json';
import { extractApiReasonMessage, REASON_BODY_READ_TIMEOUT_MS } from '../utils/extractApiErrorMessage';
import { useAddOrUpdateStatisticsReader } from './useStatisticsReaders';

vi.mock('../api/auth/auth', () => ({ getAccessTokenForRequests: () => null, tryRefreshAccessToken: vi.fn() }));

/**
 * Creating a Statistik-Leser·in through the real request client (ORISO-Admin#1738): a failed save
 * shows exactly one error toast with a translated known reason or the generic text, never server
 * text. Before, the hook used CATCH_ALL, so the form only got Error('CATCH_ALL') and its generic text
 * replaced the specific transport toast. The form's own onError wiring is covered in
 * pages/users/StatisticsReaderEdit/index.test.tsx.
 *
 * Fake timers drive everything, so the 3 s body bound is tested without real waiting.
 */
let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

const respond = (status: number, init: { reason?: string; body?: BodyInit | null; json?: unknown } = {}) =>
    vi.fn().mockResolvedValue(
        new Response(init.json === undefined ? init.body ?? null : JSON.stringify(init.json), {
            status,
            headers: {
                'Content-Type': 'application/json',
                ...(init.reason ? { 'X-Reason': init.reason } : {}),
            },
        }),
    );

/** Starts a create and returns the toast spy; the page's onError is the same one-liner. */
const startSave = () => {
    const toast = vi.spyOn(snackbar, 'error');
    const { result } = renderHook(
        () =>
            useAddOrUpdateStatisticsReader({
                onError: async (error) => {
                    snackbar.error({ message: await extractApiReasonMessage(error) });
                },
            }),
        { wrapper },
    );
    result.current.mutate({
        firstname: 'Immanuel',
        lastname: 'Kant',
        username: 'statistic_user_1',
        email: 'kant@example.test',
    });
    return toast;
};

/** Lets the request settle, well inside the body bound, and returns the toasts shown. */
const saveAndCollectToasts = async () => {
    const toast = startSave();
    await vi.advanceTimersByTimeAsync(REASON_BODY_READ_TIMEOUT_MS / 2);
    return toast;
};

describe.each([
    ['de', de],
    ['en', en],
])('Statistik-Leser save errors (%s)', (lng, resources) => {
    const text = (key: string) => (resources as Record<string, string>)[key];

    beforeAll(async () => {
        await i18next.init({ lng, resources: { [lng]: { translation: resources } }, keySeparator: false });
        await i18next.changeLanguage(lng);
    });

    beforeEach(() => {
        vi.useFakeTimers();
        client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    });

    afterEach(() => {
        client.clear();
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('names the missing Keycloak role on 404 ROLE_NOT_FOUND, in one toast', async () => {
        vi.stubGlobal('fetch', respond(404, { reason: 'ROLE_NOT_FOUND', json: { reason: 'ROLE_NOT_FOUND' } }));

        const toast = await saveAndCollectToasts();

        expect(text('message.error.ROLE_NOT_FOUND')).toBeTruthy();
        expect(toast).toHaveBeenCalledTimes(1);
        expect(toast.mock.calls[0][0]).toMatchObject({ message: text('message.error.ROLE_NOT_FOUND') });
    });

    it.each(['USERNAME_NOT_AVAILABLE', 'EMAIL_NOT_AVAILABLE'])(
        'says which field is taken on 409 %s, in one toast',
        async (reason) => {
            vi.stubGlobal('fetch', respond(409, { reason, json: { reason } }));

            const toast = await saveAndCollectToasts();

            expect(toast).toHaveBeenCalledTimes(1);
            expect(toast.mock.calls[0][0]).toMatchObject({ message: text(`message.error.${reason}`) });
        },
    );

    it('reads a known reason from the body when the header is missing', async () => {
        vi.stubGlobal('fetch', respond(409, { json: { reason: 'EMAIL_NOT_AVAILABLE' } }));

        const toast = await saveAndCollectToasts();

        expect(toast).toHaveBeenCalledTimes(1);
        expect(toast.mock.calls[0][0]).toMatchObject({ message: text('message.error.EMAIL_NOT_AVAILABLE') });
    });

    it.each([
        [400, { timestamp: '2026-12-04T13:55:25Z', status: 400, error: 'Bad Request', path: '/x' }],
        [400, { message: 'username must not be blank' }],
        [404, { timestamp: '2026-12-04T13:55:25Z', status: 404, error: 'Not Found', path: '/x' }],
        [500, { status: 500, error: 'Internal Server Error', message: 'NullPointerException at Foo' }],
        [502, { message: 'upstream connect error' }],
    ])('shows the generic text, never the server body, on %i without a known reason', async (status, json) => {
        vi.stubGlobal('fetch', respond(status, { json }));

        const toast = await saveAndCollectToasts();

        expect(toast).toHaveBeenCalledTimes(1);
        expect(toast.mock.calls[0][0]).toMatchObject({ message: text('message.error.default') });
    });

    it('falls back to the generic text on a 500 without a body, in one toast', async () => {
        vi.stubGlobal('fetch', respond(500));

        const toast = await saveAndCollectToasts();

        expect(toast).toHaveBeenCalledTimes(1);
        expect(toast.mock.calls[0][0]).toMatchObject({ message: text('message.error.default') });
    });

    it.each([400, 500])('shows the generic text when a %i body never arrives', async (status) => {
        const stalled = new ReadableStream({ start: () => undefined });
        vi.stubGlobal('fetch', respond(status, { body: stalled }));

        const toast = startSave();
        await vi.advanceTimersByTimeAsync(REASON_BODY_READ_TIMEOUT_MS - 1);
        expect(toast).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(1);
        expect(toast).toHaveBeenCalledTimes(1);
        expect(toast.mock.calls[0][0]).toMatchObject({ message: text('message.error.default') });
    });
});
