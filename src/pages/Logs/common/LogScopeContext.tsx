import { createContext, useContext } from 'react';
import type { LogScopeKind } from '../../../constants/caseHandoverAccess';

/**
 * Whose entries the signed-in admin reads (ORISO-Admin#1368). The services scope every log by the caller;
 * the Admin only says so: Träger and Beratungsstellen-Admins see the Träger filter locked and a scope hint.
 */
export interface LogScope {
    kind: LogScopeKind;
    /** The admin's own Träger (token tenant), shown in the locked filter. */
    tenantId?: number | null;
    /** Its name, shown in the locked filter and the hint; null while unknown. */
    tenantName?: string | null;
    /**
     * May list Beratungsstellen (`Agency.read`). Without it `GET /agencyadmin/agencies` answers 403, which
     * would leave for the access-denied page, so the Beratungsstelle picker is not shown at all.
     */
    agencyPicker: boolean;
}

export const LogScopeContext = createContext<LogScope>({ kind: 'platform', agencyPicker: true });

export const useLogScope = (): LogScope => useContext(LogScopeContext);
