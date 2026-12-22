import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { renderHook, waitFor } from '@testing-library/react';
import type { AccountInviteDTO } from '../../api/accountInvites/accountInvites';
import type { DpaConfirmation } from '../../api/accountInvites/dpaConfirmations';
import { confirmationsByInvite, useDpaConfirmations } from './useDpaConfirmations';

const mocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../../api/accountInvites/dpaConfirmations', () => ({ listDpaConfirmations: mocks.list }));

const invite = (id: number, tenantId: number | null, overrides: Partial<AccountInviteDTO> = {}) =>
    ({
        id,
        tenantId,
        inviteStatus: 'ACCEPTED',
        recipientEmail: `p${id}@example.org`,
        ...overrides,
    } as AccountInviteDTO);
const confirmation = (tenantId: number, recipientEmail = 'x@example.org'): DpaConfirmation => ({
    id: tenantId * 10,
    tenantId,
    state: 'SENT',
    recipientEmail,
});

describe('contract confirmations of the listed Träger', () => {
    // Braces: a returned mock would run as the test's teardown.
    beforeEach(() => {
        mocks.list.mockReset();
    });

    it('marks one row per Träger: the admin who forwarded', () => {
        const rows = [invite(1, 7), invite(2, 7, { dpaForwardedAt: '2026-01-01T00:00:00Z' }), invite(3, 8)];
        expect(Object.keys(confirmationsByInvite(rows, [confirmation(7)]))).toEqual(['2']);
    });

    it('falls back to the recorded address, then to a live row, never to a dead one', () => {
        const rows = [invite(1, 7), invite(2, 7), invite(3, 8, { inviteStatus: 'REVOKED' }), invite(4, 8)];
        const byInvite = confirmationsByInvite(rows, [confirmation(7, 'p2@example.org'), confirmation(8)]);
        expect(Object.keys(byInvite)).toEqual(['2', '4']);
        expect(confirmationsByInvite([rows[2]], [confirmation(8)])).toEqual({});
    });

    it('asks once per Träger and only when enabled', async () => {
        mocks.list.mockResolvedValue([confirmation(7)]);
        const invites = [invite(1, 7), invite(2, 7), invite(3, null)];
        const { result } = renderHook(() => useDpaConfirmations(invites, true));
        await waitFor(() => expect(Object.keys(result.current.byInvite)).toEqual(['1']));
        expect(mocks.list.mock.calls).toEqual([[[7]]]);

        mocks.list.mockClear();
        renderHook(() => useDpaConfirmations(invites, false));
        expect(mocks.list).not.toHaveBeenCalled();
    });

    it('shows nothing when the backend does not know the path yet', async () => {
        mocks.list.mockRejectedValue(new Response(null, { status: 403 }));
        const invites = [invite(1, 7)];
        const { result } = renderHook(() => useDpaConfirmations(invites, true));
        await waitFor(() => expect(mocks.list).toHaveBeenCalled());
        expect(result.current.byInvite).toEqual({});
    });
});
