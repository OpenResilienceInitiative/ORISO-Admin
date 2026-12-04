import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { usePublishDpa } from './usePublishDpa.hook';
import {
    legalDraftKey,
    readLegalDraft,
    writeLegalDraft,
} from '../components/Tenants/LegalSettings/utils/legalDraftStorage';

const mocks = vi.hoisted(() => ({ publishDpa: vi.fn() }));

vi.mock('../api/tenant/publishDpa', () => ({ publishDpa: mocks.publishDpa }));
vi.mock('./useAdminFeedback', () => ({ useAdminFeedback: () => ({ notification: { success: vi.fn() } }) }));
vi.mock('./useDpaOperationScope.hook', () => ({
    useDpaOperationScope: () => ({ scope: '1:user-abc', isCurrent: () => false }),
}));

const key = legalDraftKey('dpa', '1:user-abc') as string;

const renderPublish = () => {
    const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return renderHook(() => usePublishDpa(1), { wrapper });
};

const publishLater = () => {
    let resolve: () => void = () => undefined;
    mocks.publishDpa.mockImplementationOnce(
        () =>
            new Promise<void>((done) => {
                resolve = done;
            }),
    );
    return () => resolve();
};

afterEach(() => {
    window.localStorage.clear();
    mocks.publishDpa.mockReset();
});

describe('usePublishDpa — published draft cleanup (#1724)', () => {
    it('removes the published draft even when the editor unmounted before the publish returned', async () => {
        const draft = writeLegalDraft(key, { de: '<p>neu</p>' }, '2026-07-01T10:00:00');
        const finish = publishLater();
        const view = renderPublish();

        view.result.current.mutate({
            contentByLanguage: { de: '<p>neu</p>' },
            signingDeadlineAt: '2099-10-30T15:00:00+01:00',
            publishedDraft: { key, draft: draft! },
        });
        await waitFor(() => expect(mocks.publishDpa).toHaveBeenCalled());
        view.unmount();
        finish();

        await waitFor(() => expect(readLegalDraft(key)).toBeUndefined());
    });

    it('keeps a newer draft that another tab saved while publishing', async () => {
        const published = writeLegalDraft(key, { de: '<p>alt</p>' });
        const finish = publishLater();
        const view = renderPublish();

        view.result.current.mutate({
            contentByLanguage: { de: '<p>alt</p>' },
            signingDeadlineAt: '2099-10-30T15:00:00+01:00',
            publishedDraft: { key, draft: published! },
        });
        await waitFor(() => expect(mocks.publishDpa).toHaveBeenCalled());
        const newer = writeLegalDraft(key, { de: '<p>neuer</p>' });
        finish();

        await waitFor(() => expect(view.result.current.isSuccess).toBe(true));
        expect(readLegalDraft(key)?.revision).toBe(newer?.revision);
    });

    it('keeps the draft when the publish fails', async () => {
        const draft = writeLegalDraft(key, { de: '<p>neu</p>' });
        mocks.publishDpa.mockRejectedValueOnce(new Error('500'));
        const view = renderPublish();

        view.result.current.mutate({
            contentByLanguage: { de: '<p>neu</p>' },
            signingDeadlineAt: '2099-10-30T15:00:00+01:00',
            publishedDraft: { key, draft: draft! },
        });

        await waitFor(() => expect(view.result.current.isError).toBe(true));
        expect(readLegalDraft(key)?.revision).toBe(draft?.revision);
    });
});
