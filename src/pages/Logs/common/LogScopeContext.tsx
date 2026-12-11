import { createContext, useContext } from 'react';
import type { LogScopeKind } from '../../../constants/caseHandoverAccess';

/**
 * Whose entries the signed-in admin reads (ORISO-Admin#1368). The services scope every log by the caller;
 * the Admin only says so: Träger and Beratungsstellen-Admins see the Träger filter locked and a scope hint.
 */
export interface LogScope {
    kind: LogScopeKind;
    /** The admin's own Träger, shown in the locked filter and the hint; null while unknown. */
    tenantName?: string | null;
}

export const LogScopeContext = createContext<LogScope>({ kind: 'platform' });

export const useLogScope = (): LogScope => useContext(LogScopeContext);
