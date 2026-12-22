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
export const confirmationsByInvite = (invites: AccountInviteDTO[], confirmations: DpaConfirmation[]) => {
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

/** Confirmations of these Träger, or undefined when they could not be read. */
const readConfirmations = async (tenantKey: string): Promise<DpaConfirmation[] | undefined> => {
    if (!tenantKey) return [];
    try {
        return await listDpaConfirmations(tenantKey.split(',').map(Number));
    } catch (error) {
        // An older UserService answers 403 or 404 for the path: nothing to show, and nothing to retry.
        return error instanceof Response && [403, 404].includes(error.status) ? [] : undefined;
    }
};

/** Confirmations of the listed Träger. A failed read keeps the known ones; the invite list stays usable. */
export const useDpaConfirmations = (invites: AccountInviteDTO[], enabled: boolean) => {
    const [confirmations, setConfirmations] = useState<DpaConfirmation[]>([]);
    const [loadFailed, setLoadFailed] = useState(false);
    const revision = useRef(0);
    const tenantKey = enabled
        ? [...new Set(invites.flatMap((invite) => (invite.tenantId == null ? [] : [invite.tenantId])))]
              .slice(0, MAX_TENANTS)
              .join(',')
        : '';
    // A send can outlast the page it was started on; its reload must read the Träger listed by then.
    const listed = useRef(tenantKey);

    /** Resolves with the current confirmations, or with undefined when they could not be read. */
    const reload = useCallback(async () => {
        revision.current += 1;
        const { current } = revision;
        const loaded = await readConfirmations(listed.current);
        if (current === revision.current) {
            if (loaded) setConfirmations(loaded);
            setLoadFailed(!loaded);
        }
        return loaded;
    }, []);

    // `invites` too: every reload of the list also refreshes the confirmations.
    useEffect(() => {
        listed.current = tenantKey;
        reload();
        return () => {
            revision.current += 1;
        };
    }, [reload, tenantKey, invites]);

    const byInvite = useMemo(() => confirmationsByInvite(invites, confirmations), [invites, confirmations]);
    return { byInvite, loadFailed, reload };
};
