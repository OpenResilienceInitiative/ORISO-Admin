// @vitest-environment oriso-jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { AvatarSets } from './index';
import { askerPreviewColours } from '../../../../AvatarSetPicker/avatarSets';

const save = vi.fn();
const fixtures = vi.hoisted(() => ({
    own: {} as { avatarSetAskers?: string | null; avatarSetCounsellors?: string | null },
    effective: { id: 1, theming: {} } as undefined | { id?: number; theming: Record<string, string | undefined> },
    pending: false,
    ownError: false,
}));
vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key),
    }),
}));
vi.mock('../../../../../hooks/useTenantAppearanceFormData', () => ({
    useTenantAppearanceFormData: () => ({
        data: { id: 1, name: 'Tenant one', theming: { ...fixtures.own } },
        isLoading: false,
        isError: fixtures.ownError,
        mutate: save,
        isPending: fixtures.pending,
    }),
}));
vi.mock('../../../../../hooks/usePublicTenantData.hook', () => ({
    usePublicTenantData: () => ({ data: fixtures.effective, isFetching: false }),
}));
afterEach(() => {
    cleanup();
    save.mockClear();
    fixtures.own = {};
    fixtures.effective = { id: 1, theming: {} };
    fixtures.pending = false;
    fixtures.ownError = false;
});

const hexToRgb = (hex: string) =>
    `rgb(${[1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)).join(', ')})`;

const row = (audience: 'askers' | 'counsellors') =>
    screen.getByRole('region', { name: `avatarSets.audience.${audience}` });
const pill = (audience: 'askers' | 'counsellors', set: string) =>
    within(row(audience)).getByRole('checkbox', { name: new RegExp(`avatarSets\\.set\\.${set}`) });

describe('Avatar-Sets tile (ORISO-Admin#1527)', () => {
    it('marks the effective sets as current, falling back to the animals when nothing is chosen anywhere', () => {
        render(<AvatarSets tenantId="1" />);

        expect(pill('askers', 'animals')).toBeChecked();
        expect(pill('counsellors', 'animals')).toBeChecked();
        expect(screen.queryByRole('button', { name: 'card.edit.save' })).not.toBeInTheDocument();
    });

    it('shows what the Träger inherits from the platform', () => {
        fixtures.effective = { id: 1, theming: { avatarSetAskers: 'geometry', avatarSetCounsellors: 'initials' } };
        render(<AvatarSets tenantId="1" />);

        expect(pill('askers', 'geometry')).toBeChecked();
        expect(pill('counsellors', 'initials')).toBeChecked();
    });

    it('saves both audiences in one theming update after a change', async () => {
        render(<AvatarSets tenantId="1" />);

        fireEvent.click(pill('askers', 'geometry'));
        fireEvent.click(pill('counsellors', 'persons'));
        fireEvent.click(screen.getByRole('button', { name: 'card.edit.save' }));

        await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
        expect(save.mock.calls[0][0]).toEqual({
            theming: { avatarSetAskers: 'geometry', avatarSetCounsellors: 'persons' },
        });
    });

    it('cancel puts the pills back to the saved choice', () => {
        render(<AvatarSets tenantId="1" />);

        fireEvent.click(pill('askers', 'persons'));
        fireEvent.click(screen.getByRole('button', { name: 'card.edit.cancel' }));

        expect(pill('askers', 'animals')).toBeChecked();
        expect(save).not.toHaveBeenCalled();
    });

    it('a Träger admin without appearance rights cannot change the sets', () => {
        render(<AvatarSets tenantId="1" readOnly />);

        expect(pill('askers', 'geometry')).toBeDisabled();
        expect(screen.getByText('avatarSets.readOnlyHint')).toBeInTheDocument();
    });

    it('stays read-only until the inherited sets are known, so a save cannot pin the fallback animals', () => {
        // review: with the public read still pending, the pills would show the fallback animals and a
        // change in one row would save animals as an explicit choice for the other row as well.
        fixtures.effective = undefined;
        render(<AvatarSets tenantId="1" />);

        expect(pill('askers', 'geometry')).toBeDisabled();
    });

    it('stays read-only while the public read belongs to another tenant', () => {
        fixtures.effective = { id: 2, theming: { avatarSetAskers: 'persons' } };
        render(<AvatarSets tenantId="1" />);

        expect(pill('askers', 'geometry')).toBeDisabled();
    });

    it('is editable without the public read when the tenant chose both sets itself', () => {
        fixtures.effective = undefined;
        fixtures.own = { avatarSetAskers: 'persons', avatarSetCounsellors: 'initials' };
        render(<AvatarSets tenantId="1" />);

        expect(pill('askers', 'persons')).toBeChecked();
        expect(pill('askers', 'geometry')).toBeEnabled();
    });

    it('locks the pills while a save is in flight, so a newer change cannot be dropped', () => {
        fixtures.pending = true;
        render(<AvatarSets tenantId="1" />);

        expect(pill('askers', 'geometry')).toBeDisabled();
    });

    it('drops the save action when the tile turns read-only after an edit', () => {
        const { rerender } = render(<AvatarSets tenantId="1" />);
        fireEvent.click(pill('askers', 'geometry'));
        expect(screen.getByRole('button', { name: 'card.edit.save' })).toBeInTheDocument();

        rerender(<AvatarSets tenantId="1" readOnly />);

        expect(screen.queryByRole('button', { name: 'card.edit.save' })).not.toBeInTheDocument();
    });

    it('keeps showing the saved sets until the public read catches up', async () => {
        render(<AvatarSets tenantId="1" />);
        fireEvent.click(pill('askers', 'geometry'));
        fireEvent.click(screen.getByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(save).toHaveBeenCalledTimes(1));

        act(() => save.mock.calls[0][1].onSuccess());

        expect(pill('askers', 'geometry')).toBeChecked();
        expect(screen.queryByRole('button', { name: 'card.edit.save' })).not.toBeInTheDocument();
    });

    it('lets the platform tenant make its first choice: it has no parent to inherit from', () => {
        // review (P1): tenant 0 has no public by-ID read, so waiting for it would lock the tile forever.
        fixtures.effective = undefined;
        fixtures.own = { avatarSetAskers: 'geometry' };
        render(<AvatarSets tenantId="0" />);

        expect(pill('askers', 'geometry')).toBeChecked();
        expect(pill('counsellors', 'animals')).toBeChecked();
        expect(pill('counsellors', 'persons')).toBeEnabled();
    });

    it('drops the unsaved choice of the previous tenant when another tenant opens', () => {
        // review: client-side navigation between two tenants' theme settings reuses this component.
        const { rerender } = render(<AvatarSets tenantId="1" />);
        fireEvent.click(pill('askers', 'geometry'));
        expect(screen.getByRole('button', { name: 'card.edit.save' })).toBeInTheDocument();

        fixtures.effective = { id: 2, theming: {} };
        rerender(<AvatarSets tenantId="2" />);

        expect(pill('askers', 'geometry')).toBeEnabled();
        expect(pill('askers', 'animals')).toBeChecked();
        expect(screen.queryByRole('button', { name: 'card.edit.save' })).not.toBeInTheDocument();
    });

    it('colours both previews with the effective primary of this tenant', () => {
        fixtures.effective = { id: 1, theming: { primaryColor: '#0a7a3c' } };
        render(<AvatarSets tenantId="1" />);

        const tiles = screen.getAllByTestId('avatar-set-preview-tile');
        // The primary reaches the picker...
        const root = tiles[0].closest('[data-avatar-preview-fill]') as HTMLElement;
        expect(root).toHaveAttribute('data-avatar-preview-fill', '#0a7a3c');
        // ...counsellor tiles take it through the custom property, asker tiles their own palette colour.
        expect(root.style.getPropertyValue('--avatar-preview-fill')).toBe('#0a7a3c');
        const counsellorTile = tiles.find((tile) => tile.dataset.audience === 'counsellors')!;
        expect(counsellorTile.style.backgroundColor).toBe('');
        const askerTile = tiles.find((tile) => tile.dataset.audience === 'askers')!;
        const [firstAsker] = askerPreviewColours();
        expect(askerTile.style.backgroundColor).toBe(hexToRgb(firstAsker.fill));
        expect(askerTile.style.backgroundColor).not.toBe(hexToRgb('#0a7a3c'));
    });

    it('marks no set as current while the effective sets are unknown (read pending or failed)', () => {
        // review: the fallback animals must not be labelled "aktuell" before the real sets are known.
        fixtures.effective = undefined;
        render(<AvatarSets tenantId="1" />);

        expect(pill('askers', 'animals')).not.toHaveAccessibleName(/currentLabel/);
        expect(pill('counsellors', 'animals')).not.toHaveAccessibleName(/currentLabel/);
    });

    it('says the sets are loading while the effective read is pending', () => {
        fixtures.effective = undefined;
        render(<AvatarSets tenantId="1" />);

        expect(screen.getByRole('status')).toHaveTextContent('avatarSets.loading');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('reports a failed public read instead of waiting forever', () => {
        // The public read answers a failure with an empty tenant (no id).
        fixtures.effective = { theming: {} };
        render(<AvatarSets tenantId="1" />);

        expect(screen.getByRole('alert')).toHaveTextContent('avatarSets.loadError');
        expect(pill('askers', 'geometry')).toBeDisabled();
        expect(pill('askers', 'animals')).not.toHaveAccessibleName(/currentLabel/);
    });

    it('reports a failed tenant read', () => {
        fixtures.ownError = true;
        render(<AvatarSets tenantId="1" />);

        expect(screen.getByRole('alert')).toHaveTextContent('avatarSets.loadError');
        expect(pill('askers', 'geometry')).toBeDisabled();
    });

    it('shows no status once the sets are known', () => {
        render(<AvatarSets tenantId="1" />);

        expect(screen.queryByRole('status')).not.toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('cannot cancel while a save is in flight', () => {
        const { rerender } = render(<AvatarSets tenantId="1" />);
        fireEvent.click(pill('askers', 'geometry'));
        fixtures.pending = true;
        rerender(<AvatarSets tenantId="1" />);

        expect(screen.getByRole('button', { name: 'card.edit.cancel' })).toBeDisabled();
    });

    it('lets a later server change win once the read has caught up with the save', async () => {
        // review: the temporary override must not resurrect the saved sets after another admin changes them back.
        const { rerender } = render(<AvatarSets tenantId="1" />);
        fireEvent.click(pill('askers', 'geometry'));
        fireEvent.click(screen.getByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
        act(() => save.mock.calls[0][1].onSuccess());

        fixtures.effective = { id: 1, theming: { avatarSetAskers: 'geometry' } };
        rerender(<AvatarSets tenantId="1" />);
        fixtures.effective = { id: 1, theming: {} };
        rerender(<AvatarSets tenantId="1" />);

        expect(pill('askers', 'animals')).toBeChecked();
    });

    it('ignores a save that finishes after another tenant opened', async () => {
        // review: the old tenant's saved sets must not show up as the new tenant's current sets.
        const { rerender } = render(<AvatarSets tenantId="1" />);
        fireEvent.click(pill('askers', 'geometry'));
        fireEvent.click(screen.getByRole('button', { name: 'card.edit.save' }));
        await waitFor(() => expect(save).toHaveBeenCalledTimes(1));

        fixtures.effective = { id: 2, theming: {} };
        rerender(<AvatarSets tenantId="2" />);
        fireEvent.click(pill('counsellors', 'persons'));
        act(() => save.mock.calls[0][1].onSuccess());

        expect(pill('askers', 'animals')).toBeChecked();
        expect(pill('counsellors', 'persons')).toBeChecked();
        expect(screen.getByRole('button', { name: 'card.edit.save' })).toBeInTheDocument();
    });
});
