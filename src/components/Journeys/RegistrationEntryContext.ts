import { createContext, useContext } from 'react';
import type { RegistrationEntry } from './journey';

/**
 * The registration entry being edited in the journeys dialog (ADR-040). Provided on the platform
 * level for Mailberatung only; Träger and centres never get it, so they neither see nor edit it.
 */
export interface RegistrationEntryEditing {
    entry: RegistrationEntry;
    onChange: (entry: RegistrationEntry) => void;
}

export const RegistrationEntryContext = createContext<RegistrationEntryEditing | undefined>(undefined);

export const useRegistrationEntry = () => useContext(RegistrationEntryContext);
