import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import i18n from '../../../i18n';
import { CallKeyRotationSettingsCard } from '.';

beforeAll(async () => {
    await i18n.changeLanguage('de');
});

describe('CallKeyRotationSettingsCard', () => {
    it('saves today’s behaviour and the suggested group size as defaults', async () => {
        const user = userEvent.setup();
        const onSave = vi.fn();
        render(<CallKeyRotationSettingsCard isLoading={false} onSave={onSave} />);

        await user.click(screen.getByRole('button', { name: 'Bearbeiten' }));
        await user.click(screen.getByRole('button', { name: 'Speichern' }));

        await waitFor(() =>
            expect(onSave).toHaveBeenCalledWith(
                { callKeyRotation: 'LEAVE', callKeyRotationJoinLimit: 10 },
                expect.anything(),
            ),
        );
    });

    it('lets the group size be switched off with 0', async () => {
        const user = userEvent.setup();
        const onSave = vi.fn();
        render(<CallKeyRotationSettingsCard rotation="JOIN_AND_LEAVE" isLoading={false} onSave={onSave} />);

        await user.click(screen.getByRole('button', { name: 'Bearbeiten' }));
        const limit = screen.getByRole('spinbutton');
        await user.clear(limit);
        await user.type(limit, '0');
        await user.click(screen.getByRole('button', { name: 'Speichern' }));

        await waitFor(() =>
            expect(onSave).toHaveBeenCalledWith(
                { callKeyRotation: 'JOIN_AND_LEAVE', callKeyRotationJoinLimit: 0 },
                expect.anything(),
            ),
        );
    });

    it('cannot be edited by anyone but the platform admin', () => {
        render(<CallKeyRotationSettingsCard disabled isLoading={false} onSave={vi.fn()} />);

        expect(screen.queryByRole('button', { name: 'Bearbeiten' })).not.toBeInTheDocument();
    });
});
