import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { FETCH_ERRORS } from '../api/fetchData';
import { useCaseHandoverLogsData } from './useCaseHandoverLogsData';

const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        {children}
    </QueryClientProvider>
);

describe('useCaseHandoverLogsData', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('reports a 403 as FORBIDDEN to the page instead of leaving for the access-denied page', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(null, { status: 403 })),
        );
        const before = window.location.href;

        const { result } = renderHook(() => useCaseHandoverLogsData({ page: 1, perPage: 20 }), { wrapper });

        await waitFor(() => expect(result.current.isError).toBe(true));
        expect((result.current.error as Error).message).toBe(FETCH_ERRORS.FORBIDDEN);
        expect(window.location.href).toBe(before);
    });
});

describe('log hooks: a refused filter', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    // ORISO-Admin#1368: a 400 means the server refused a filter, which the tab says apart from a failure.
    it('reports a 400 as BAD_REQUEST to the page', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(null, { status: 400 })),
        );
        const { result } = renderHook(() => useCaseHandoverLogsData({ page: 1, perPage: 20 }), { wrapper });

        await waitFor(() => expect(result.current.isError).toBe(true));
        expect((result.current.error as Error).message).toBe(FETCH_ERRORS.BAD_REQUEST);
    });
});
