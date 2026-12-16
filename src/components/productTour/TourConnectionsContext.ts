import { createContext } from 'react';
import { getRelatedAdminTours } from './tourConnections';

export interface TourConnections {
    related: ReturnType<typeof getRelatedAdminTours>;
    /** A missing destination opens the full overview. */
    leaveStep: (index: number, destination?: string) => void;
}

export const TourConnectionsContext = createContext<TourConnections | null>(null);
