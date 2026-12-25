import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { invalidateInviteEmailPreviews, inviteEmailPreviewKey } from './inviteEmailPreviewCache';

interface Preview {
    subject: string;
}

const deferred = () => {
    let resolve: (value: Preview) => void = () => undefined;
    const promise = new Promise<Preview>((res) => {
        resolve = res;
    });
    return { promise, resolve };
};

// The same query options as useInviteEmailPreview, without its API module.
const usePreview = (tenantId: number, queryFn: () => Promise<Preview>) =>
    useQuery<Preview>({
        queryKey: inviteEmailPreviewKey({ tenantId, language: 'de' }),
        queryFn,
        retry: false,
        staleTime: 60_000,
        refetchOnWindowFocus: false,
    });

describe('invalidateInviteEmailPreviews with a preview on screen', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    // ORISO-Frontend#2926: a first preview fetch that starts inside the backend's 10 s branding
    // cache window still gets the old branding. TanStack keeps a running fetch of a query without
    // data on invalidate, so without cancelling it that old answer would stay fresh for a minute.
    it('replaces an old-branding answer that was still loading when the cache window ended', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const wrapper = ({ children }: { children: React.ReactNode }) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        );

        invalidateInviteEmailPreviews(client, 1);
        await vi.advanceTimersByTimeAsync(9_900);

        const oldAnswer = deferred();
        const traegerFetch = vi
            .fn<() => Promise<Preview>>()
            .mockReturnValueOnce(oldAnswer.promise)
            .mockResolvedValue({ subject: 'new branding' });
        const otherTraegerFetch = vi.fn<() => Promise<Preview>>().mockResolvedValue({ subject: 'other' });
        const { result } = renderHook(
            () => ({ traeger: usePreview(1, traegerFetch), other: usePreview(2, otherTraegerFetch) }),
            { wrapper },
        );
        await waitFor(() => expect(result.current.other.data?.subject).toBe('other'));
        expect(traegerFetch).toHaveBeenCalledTimes(1);

        // The delayed pass runs while the first fetch is still loading ...
        await vi.advanceTimersByTimeAsync(700);
        // ... and the old answer arrives after it.
        await act(async () => {
            oldAnswer.resolve({ subject: 'old branding' });
        });

        await waitFor(() => expect(result.current.traeger.data?.subject).toBe('new branding'));
        expect(traegerFetch).toHaveBeenCalledTimes(2);
        // Another Träger's preview is not fetched again.
        expect(otherTraegerFetch).toHaveBeenCalledTimes(1);
    });

    it('refetches a preview on screen after the save', async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const wrapper = ({ children }: { children: React.ReactNode }) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        );
        const traegerFetch = vi
            .fn<() => Promise<Preview>>()
            .mockResolvedValueOnce({ subject: 'old branding' })
            .mockResolvedValue({ subject: 'new branding' });
        const { result } = renderHook(() => usePreview(1, traegerFetch), { wrapper });
        await waitFor(() => expect(result.current.data?.subject).toBe('old branding'));

        act(() => invalidateInviteEmailPreviews(client, 1));

        await waitFor(() => expect(result.current.data?.subject).toBe('new branding'));
    });
});
