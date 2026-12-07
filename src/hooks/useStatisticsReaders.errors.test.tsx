import type { ReactNode } from 'react';
import i18next from 'i18next';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { snackbar } from '../components/Snackbar';
import { REASON_BODY_READ_TIMEOUT_MS } from '../utils/extractApiErrorMessage';
import de from '../locales/de/translation.json';
import en from '../locales/en/translation.json';
import { statisticsReaderSaveErrorMessage, useAddOrUpdateStatisticsReader } from './useStatisticsReaders';

vi.mock('../api/auth/auth', () => ({ getAccessTokenForRequests: () => null, tryRefreshAccessToken: vi.fn() }));

/**
 * Creating a Statistik-Leser·in through the real request client: a failed save shows exactly one
 * error toast, and it carries the server's reason. Before, the hook used CATCH_ALL, so the form only
 * got Error('CATCH_ALL') and its generic text replaced the specific transport toast. The toast text
 * comes from the same `statisticsReaderSaveErrorMessage` the form uses.
 */
const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
        {children}
    </QueryClientProvider>
);

const respond = (status: number, init: { reason?: string; body?: unknown } = {}) =>
    vi.fn().mockResolvedValue(
        new Response(init.body === undefined ? null : JSON.stringify(init.body), {
            status,
            headers: {
                'Content-Type': 'application/json',
                ...(init.reason ? { 'X-Reason': init.reason } : {}),
            },
        }),
    );

const saveAndCollectToasts = async () => {
    const toast = vi.spyOn(snackbar, 'error');
    const { result } = renderHook(
        () =>
            useAddOrUpdateStatisticsReader({
                onError: async (error) => {
                    snackbar.error({ message: await statisticsReaderSaveErrorMessage(error) });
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
    await waitFor(() => expect(result.current.isError).toBe(true));
    await waitFor(() => expect(toast).toHaveBeenCalled());
    // A late second toast (e.g. a transport one) must fail the count too.
    await new Promise((resolve) => {
        setTimeout(resolve, 20);
    });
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

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('names the missing Keycloak role on 404 ROLE_NOT_FOUND, in one toast', async () => {
        vi.stubGlobal('fetch', respond(404, { reason: 'ROLE_NOT_FOUND', body: { reason: 'ROLE_NOT_FOUND' } }));

        const toast = await saveAndCollectToasts();

        expect(text('message.error.ROLE_NOT_FOUND')).toBeTruthy();
        expect(toast).toHaveBeenCalledTimes(1);
        expect(toast.mock.calls[0][0]).toMatchObject({ message: text('message.error.ROLE_NOT_FOUND') });
    });

    it.each(['USERNAME_NOT_AVAILABLE', 'EMAIL_NOT_AVAILABLE'])(
        'says which field is taken on 409 %s, in one toast',
        async (reason) => {
            vi.stubGlobal('fetch', respond(409, { reason, body: { reason } }));

            const toast = await saveAndCollectToasts();

            expect(toast).toHaveBeenCalledTimes(1);
            expect(toast.mock.calls[0][0]).toMatchObject({ message: text(`message.error.${reason}`) });
        },
    );

    it.each([
        [404, { timestamp: '2026-12-04T13:55:25Z', status: 404, error: 'Not Found', path: '/x' }],
        [500, { status: 500, error: 'Internal Server Error', message: 'NullPointerException at Foo' }],
        [502, { message: 'upstream connect error' }],
    ])('shows the generic text, never the server body, on %i without a reason', async (status, body) => {
        vi.stubGlobal('fetch', respond(status, { body }));

        const toast = await saveAndCollectToasts();

        expect(toast).toHaveBeenCalledTimes(1);
        expect(toast.mock.calls[0][0]).toMatchObject({ message: text('message.error.default') });
    });

    it('keeps a readable 400 validation message', async () => {
        vi.stubGlobal('fetch', respond(400, { body: { message: 'username must not be blank' } }));

        const toast = await saveAndCollectToasts();

        expect(toast).toHaveBeenCalledTimes(1);
        expect(toast.mock.calls[0][0]).toMatchObject({ message: 'username must not be blank' });
    });

    it('shows the generic text when a 500 body never arrives', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        const stalled = new ReadableStream({ start: () => undefined });
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(stalled, { status: 500 })));
        const toast = vi.spyOn(snackbar, 'error');
        const { result } = renderHook(
            () =>
                useAddOrUpdateStatisticsReader({
                    onError: async (error) => {
                        snackbar.error({ message: await statisticsReaderSaveErrorMessage(error) });
                    },
                }),
            { wrapper },
        );
        result.current.mutate({ firstname: 'Immanuel', lastname: 'Kant', email: 'kant@example.test' });
        await waitFor(() => expect(fetch).toHaveBeenCalled());
        await vi.advanceTimersByTimeAsync(REASON_BODY_READ_TIMEOUT_MS - 100);
        expect(toast).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(100);

        await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
        expect(toast.mock.calls[0][0]).toMatchObject({ message: text('message.error.default') });
        vi.useRealTimers();
    });

    it('falls back to the generic text on a 500 without a reason, in one toast', async () => {
        vi.stubGlobal('fetch', respond(500));

        const toast = await saveAndCollectToasts();

        expect(toast).toHaveBeenCalledTimes(1);
        expect(toast.mock.calls[0][0]).toMatchObject({ message: text('message.error.default') });
    });
});
