// @vitest-environment oriso-jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { AvatarSets } from './index';

const save = vi.fn();
const fixtures = vi.hoisted(() => ({
    own: {} as { avatarSetAskers?: string | null; avatarSetCounsellors?: string | null },
    effective: undefined as undefined | { id: number; theming: Record<string, string | undefined> },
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
        isError: false,
        mutate: save,
    }),
}));
vi.mock('../../../../../hooks/usePublicTenantData.hook', () => ({
    usePublicTenantData: () => ({ data: fixtures.effective, isFetching: false }),
}));
afterEach(() => {
    cleanup();
    save.mockClear();
    fixtures.own = {};
    fixtures.effective = undefined;
});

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
});
