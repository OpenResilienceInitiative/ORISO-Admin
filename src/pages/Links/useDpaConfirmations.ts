import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AccountInviteDTO } from '../../api/accountInvites/accountInvites';
import { listDpaConfirmations, type DpaConfirmation } from '../../api/accountInvites/dpaConfirmations';
import { isDeadInvite } from './inviteProgress/derivePhases';

/** Same limit as the backend; the invite list never shows more rows per page. */
const MAX_TENANTS = 100;

/**
 * One row per Träger carries its confirmation: the admin who forwarded the contract documents, else
 * the row with the recorded address, else the first live one.
 */
export const confirmationsByInvite = (
    invites: AccountInviteDTO[],
    confirmations: DpaConfirmation[],
): Record<number, DpaConfirmation> => {
    const byInvite: Record<number, DpaConfirmation> = {};
    confirmations.forEach((confirmation) => {
        const rows = invites.filter((invite) => invite.tenantId === confirmation.tenantId && !isDeadInvite(invite));
        const row =
            rows.find((invite) => invite.dpaForwardedAt != null) ??
            rows.find((invite) => invite.recipientEmail === confirmation.recipientEmail) ??
            rows[0];
        if (row) byInvite[row.id] = confirmation;
    });
    return byInvite;
};

/** Confirmations of the listed Träger; a failed read shows none, the invite list stays usable. */
export const useDpaConfirmations = (invites: AccountInviteDTO[], enabled: boolean) => {
    const [confirmations, setConfirmations] = useState<DpaConfirmation[]>([]);
    const revision = useRef(0);
    const tenantKey = enabled
        ? [...new Set(invites.flatMap((invite) => (invite.tenantId == null ? [] : [invite.tenantId])))]
              .slice(0, MAX_TENANTS)
              .join(',')
        : '';

    const reload = useCallback(async () => {
        revision.current += 1;
        const current = revision.current;
        const loaded = tenantKey ? await listDpaConfirmations(tenantKey.split(',').map(Number)).catch(() => []) : [];
        if (current === revision.current) setConfirmations(loaded);
    }, [tenantKey]);

    // `invites` too: every reload of the list also refreshes the confirmations.
    useEffect(() => {
        reload();
        return () => {
            revision.current += 1;
        };
    }, [reload, invites]);

    const byInvite = useMemo(() => confirmationsByInvite(invites, confirmations), [invites, confirmations]);
    return { byInvite, reload };
};
