import { useEffect, useMemo, useState } from 'react';
import type { TutorialProgressItem } from '../../api/tutorial/getTutorialProgress';
import { versionedTourProgressRepository } from './versionedTourProgressRepository';

const emptyProgress: TutorialProgressItem[] = [];

type ProgressRequest = { opening: number; revision: number; retryCount: number };
type ProgressResult =
    | { request: ProgressRequest; status: 'loaded'; items: TutorialProgressItem[] }
    | { request: ProgressRequest; status: 'failed' };

/** Keeps the result of the current menu opening, progress revision and retry together. */
export const useAdminTourProgress = (revision: number, opening: number | null) => {
    const [retryCount, setRetryCount] = useState(0);
    const [result, setResult] = useState<ProgressResult>();
    const request = useMemo(
        () => (opening === null ? null : { opening, revision, retryCount }),
        [opening, revision, retryCount],
    );

    useEffect(() => {
        if (!request) return undefined;
        let cancelled = false;
        versionedTourProgressRepository.getProgress().then(
            (items) => {
                if (!cancelled) setResult({ request, status: 'loaded', items });
            },
            () => {
                if (!cancelled) setResult({ request, status: 'failed' });
            },
        );
        return () => {
            cancelled = true;
        };
    }, [request]);

    const latest = result?.request === request ? result : undefined;
    return {
        status: latest?.status ?? 'loading',
        progress: latest?.status === 'loaded' ? latest.items : emptyProgress,
        retry: () => setRetryCount((count) => count + 1),
    };
};
