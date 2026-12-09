import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import i18n from '../../../../../i18n';
import type { RecipientScopePolicy } from '../../../../../types/permissionPolicy';
import { RecipientScopeControl } from './RecipientScopeControl';

// Seam 2: what an admin sees and can do on the "Internal group chats" tile. Since the Funktionszugriff
// clean-up it is the same card as every other setting there: the status with its lock, and the
// shared policy menu (scope × Adjustable/Requirement) that saves on selection. Strings are asserted
// as literals (DE + EN).

afterEach(cleanup);

beforeAll(async () => {
    await i18n.changeLanguage('en');
});

type Level = 'platform' | 'tenant';

/** What TenantService#321 serves while nothing is set anywhere. */
const SERVED_DEFAULT: RecipientScopePolicy = { value: 'AGENCY', mode: 'SUGGESTED', inherited: true };

const setup = (
    props: { level?: Level; policy?: RecipientScopePolicy; disabled?: boolean; onSave?: () => Promise<unknown> } = {},
) => {
    const onSave = vi.fn(props.onSave ?? (() => Promise.resolve()));
    const user = userEvent.setup();
    const view = render(
        <RecipientScopeControl
            level={props.level ?? 'platform'}
            policy={'policy' in props ? props.policy : SERVED_DEFAULT}
            disabled={props.disabled}
            onSave={onSave}
        />,
    );
    return { user, onSave, ...view };
};

const menuButton = () => screen.getByRole('button', { name: /^Who can be picked: Open requirement/ });
const menuEntries = () => within(screen.getByRole('list')).getAllByRole('button');

describe('looks like the other Funktionszugriff settings', () => {
    it('has no radios, no separate Adjustable/Requirement switch and no Save button', () => {
        setup();
        expect(screen.queryByRole('radio')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Requirement' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Adjustable' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    });

    it('shows the setting, its status with the lock and the chosen scope in one card', () => {
        const { container } = setup({ policy: { value: 'TENANT', mode: 'ENFORCED', inherited: false } });
        const card = container.querySelector('[data-feature-policy="recipientScope"]') as HTMLElement;
        expect(within(card).getByText('Who can be picked')).toBeInTheDocument();
        expect(within(card).getByText('Requirement')).toBeInTheDocument();
        expect(card.querySelector('[data-testid="LockIcon"]')).toBeInTheDocument();
        expect(
            within(card).getByText(
                'Counsellors can pick colleagues of their own provider, from all of its counselling centres.',
            ),
        ).toBeInTheDocument();
    });

    it('shows the open lock for an adjustable scope', () => {
        const { container } = setup();
        expect(container.querySelector('[data-icon="lock-open-right-filled"]')).toBeInTheDocument();
        expect(screen.getByText('Adjustable')).toBeInTheDocument();
    });

    it('says in one line that subset rooms stay members-only', () => {
        setup();
        expect(screen.getByText(/always for their members only/)).toBeInTheDocument();
    });

    it('marks the value as inherited from the platform on a Träger, and as the default on the platform', () => {
        const { unmount } = setup({ level: 'tenant', policy: { value: 'TENANT', mode: 'SUGGESTED', inherited: true } });
        expect(screen.getByText('Inherited from the platform')).toBeInTheDocument();
        unmount();
        setup({ level: 'platform', policy: { value: 'AGENCY', mode: 'SUGGESTED', inherited: true } });
        expect(screen.getByText('Default – not changed yet')).toBeInTheDocument();
    });

    it('does not claim inheritance for a value the Träger set itself', () => {
        setup({ level: 'tenant', policy: { value: 'PLATFORM', mode: 'SUGGESTED', inherited: false } });
        expect(screen.queryByText('Inherited from the platform')).not.toBeInTheDocument();
        expect(screen.getByText('Set by this provider')).toBeInTheDocument();
    });
});

describe('platform admin', () => {
    it('offers every scope as a requirement and as adjustable, each with its sentence', async () => {
        const { user } = setup();
        expect(menuButton()).toHaveAccessibleName(
            'Who can be picked: Open requirement or recommendation choices – Counselling centre only · Adjustable',
        );
        await user.click(menuButton());
        expect(menuEntries().map((entry) => entry.textContent)).toEqual([
            expect.stringContaining('Counselling centre only · Requirement'),
            expect.stringContaining('Provider-wide · Requirement'),
            expect.stringContaining('Platform-wide · Requirement'),
            expect.stringContaining('Counselling centre only · Adjustable'),
            expect.stringContaining('Provider-wide · Adjustable'),
            expect.stringContaining('Platform-wide · Adjustable'),
        ]);
        expect(screen.getByRole('button', { name: 'Platform-wide · Adjustable' })).toHaveAccessibleDescription(
            'Counsellors can pick any colleague on the platform.',
        );
    });

    it('saves scope and mode as soon as an entry is picked', async () => {
        const { user, onSave } = setup();
        await user.click(menuButton());
        await user.click(screen.getByRole('button', { name: 'Provider-wide · Requirement' }));
        expect(onSave).toHaveBeenCalledWith({ value: 'TENANT', mode: 'ENFORCED' });
    });

    it('is never locked, even for a stored requirement', () => {
        setup({ policy: { value: 'TENANT', mode: 'ENFORCED', inherited: true } });
        expect(menuButton()).toBeEnabled();
    });
});

describe('Träger admin', () => {
    it('chooses the scope only; it is saved as adjustable', async () => {
        const { user, onSave } = setup({ level: 'tenant' });
        await user.click(screen.getByRole('button', { name: /^Who can be picked: Open choices/ }));
        expect(menuEntries()).toHaveLength(3);
        expect(screen.queryByRole('button', { name: /Requirement$/ })).not.toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Provider-wide · Adjustable' }));
        expect(onSave).toHaveBeenCalledWith({ value: 'TENANT', mode: 'SUGGESTED' });
    });

    it('sees a platform requirement read-only, with the lock', () => {
        const { container } = setup({
            level: 'tenant',
            policy: { value: 'TENANT', mode: 'ENFORCED', inherited: true },
        });
        expect(screen.queryByRole('button', { name: /Open requirement/ })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Who can be picked: Provider-wide · Requirement' })).toBeDisabled();
        expect(container.querySelector('[data-testid="LockIcon"]')).toBeInTheDocument();
        expect(
            screen.getByText('The platform sets this as a requirement. You can see it here but not change it.'),
        ).toBeInTheDocument();
    });
});

describe('backend without the field', () => {
    // TenantService#321 not deployed: a save would be ignored and the page would snap back, silently.
    it.each(['platform', 'tenant'] as const)('is read-only with a note on the %s page, no inherited claim', (level) => {
        setup({ level, policy: undefined });
        expect(screen.queryByRole('button', { name: /Open requirement/ })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Who can be picked: Counselling centre only/ })).toBeDisabled();
        expect(screen.getByText('This setting is not available yet.')).toBeInTheDocument();
        expect(screen.queryByText('Inherited from the platform')).not.toBeInTheDocument();
        expect(screen.queryByText(/The platform recommends this/)).not.toBeInTheDocument();
    });

    it('says so in German', async () => {
        await i18n.changeLanguage('de');
        try {
            setup({ policy: undefined });
            expect(screen.getByText('Diese Einstellung ist noch nicht verfügbar.')).toBeInTheDocument();
        } finally {
            await i18n.changeLanguage('en');
        }
    });
});

describe('while internal group chats are switched off', () => {
    it('stays visible but cannot be opened, and says why', () => {
        setup({ disabled: true });
        expect(menuButton()).toBeDisabled();
        expect(screen.getByText('Available only while the card is activated.')).toBeInTheDocument();
    });
});

describe('saving', () => {
    it('keeps the menu closed and disabled while the save runs', async () => {
        let finish: () => void = () => undefined;
        const { user } = setup({
            onSave: () =>
                new Promise<void>((resolve) => {
                    finish = resolve;
                }),
        });
        await user.click(menuButton());
        await user.click(screen.getByRole('button', { name: 'Platform-wide · Adjustable' }));
        expect(menuButton()).toBeDisabled();
        finish();
        await waitFor(() => expect(menuButton()).toBeEnabled());
    });

    it('says the save failed in the same words as the other settings, and allows another try', async () => {
        const onSave = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(undefined);
        const user = userEvent.setup();
        render(<RecipientScopeControl level="platform" policy={SERVED_DEFAULT} onSave={onSave} />);

        await user.click(menuButton());
        await user.click(screen.getByRole('button', { name: 'Platform-wide · Adjustable' }));

        expect(await screen.findByTestId('snackbar')).toHaveTextContent(
            'The setting could not be saved. The last saved value is shown again.',
        );
        // The served value is shown again.
        expect(menuButton()).toHaveAccessibleName(/Counselling centre only · Adjustable$/);

        await user.click(menuButton());
        await user.click(screen.getByRole('button', { name: 'Platform-wide · Adjustable' }));
        await waitFor(() => expect(screen.queryByTestId('snackbar')).not.toBeInTheDocument());
        expect(onSave).toHaveBeenCalledTimes(2);
    });
});

describe('failed save with an optimistic page', () => {
    // The page shows the picked value at once and rolls it back when the server says no; that
    // rollback must not wipe the error the admin needs to read.
    it('keeps the error when the value rolls back after the rejection', async () => {
        const user = userEvent.setup();
        let rerenderWith: (policy: RecipientScopePolicy) => void = () => undefined;
        const onSave = vi.fn(async (next: Pick<RecipientScopePolicy, 'value' | 'mode'>) => {
            rerenderWith({ ...next, inherited: false });
            throw new Error('400');
        });
        const view = render(<RecipientScopeControl level="platform" policy={SERVED_DEFAULT} onSave={onSave} />);
        rerenderWith = (policy) =>
            view.rerender(<RecipientScopeControl level="platform" policy={policy} onSave={onSave} />);

        await user.click(menuButton());
        await user.click(screen.getByRole('button', { name: 'Platform-wide · Adjustable' }));
        await screen.findByTestId('snackbar');
        rerenderWith(SERVED_DEFAULT);

        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
        expect(screen.getByTestId('snackbar')).toHaveTextContent('The setting could not be saved.');
    });
});

describe('code review (#1756)', () => {
    it('saves nothing when the entry already in force is picked again, so an inherited value keeps following the platform', async () => {
        const { user, onSave } = setup({
            level: 'tenant',
            policy: { value: 'TENANT', mode: 'SUGGESTED', inherited: true },
        });
        await user.click(screen.getByRole('button', { name: /^Who can be picked: Open choices/ }));
        await user.click(screen.getByRole('button', { name: 'Provider-wide · Adjustable' }));
        expect(onSave).not.toHaveBeenCalled();
    });

    it('gives the menu back its focus once the save is through', async () => {
        const { user } = setup();
        await user.click(menuButton());
        await user.click(screen.getByRole('button', { name: 'Platform-wide · Adjustable' }));
        await waitFor(() => expect(menuButton()).toHaveFocus());
    });

    it('shows the picked scope while it is being saved', async () => {
        const { user } = setup({ onSave: () => new Promise<void>(() => undefined) });
        await user.click(menuButton());
        await user.click(screen.getByRole('button', { name: 'Platform-wide · Requirement' }));
        expect(menuButton()).toHaveAccessibleName(/Platform-wide · Requirement$/);
        expect(screen.getByText('Counsellors can pick any colleague on the platform.')).toBeInTheDocument();
    });

    it('keeps a requirement the Träger stored itself', async () => {
        const { user, onSave } = setup({
            level: 'tenant',
            policy: { value: 'AGENCY', mode: 'ENFORCED', inherited: false },
        });
        await user.click(screen.getByRole('button', { name: /^Who can be picked: Open choices/ }));
        await user.click(screen.getByRole('button', { name: 'Platform-wide · Requirement' }));
        expect(onSave).toHaveBeenCalledWith({ value: 'PLATFORM', mode: 'ENFORCED' });
    });

    it('does not promise a requirement choice to a Träger', () => {
        setup({ level: 'tenant' });
        expect(screen.queryByRole('button', { name: /Open requirement/ })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Who can be picked: Open choices – / })).toBeEnabled();
    });

    it('names its row by the setting it shows', () => {
        const { container } = render(
            <RecipientScopeControl
                level="platform"
                policy={SERVED_DEFAULT}
                onSave={vi.fn()}
                featureKey="calendarVisibilityScope"
            />,
        );
        expect(container.querySelector('[data-feature-policy="calendarVisibilityScope"]')).not.toBeNull();
    });
});

describe('German', () => {
    it('shows the scopes, modes and sentences in German', async () => {
        await i18n.changeLanguage('de');
        try {
            const { user } = setup({ level: 'platform' });
            await user.click(
                screen.getByRole('button', { name: /^Wer kann ausgewählt werden: Auswahl „Vorgabe oder Empfehlung“/ }),
            );
            expect(
                screen.getByRole('button', { name: 'Auf die Beratungsstelle begrenzt · Vorgabe' }),
            ).toHaveAccessibleDescription(
                'Berater:innen können nur Kolleg:innen ihrer eigenen Beratungsstelle auswählen.',
            );
            expect(screen.getByRole('button', { name: 'Trägerweit · Anpassbar' })).toBeInTheDocument();
            expect(screen.getByRole('button', { name: 'Plattformweit · Anpassbar' })).toBeInTheDocument();
        } finally {
            await i18n.changeLanguage('en');
        }
    });

    it('explains the locked choice in correct German', async () => {
        await i18n.changeLanguage('de');
        try {
            setup({ level: 'tenant', policy: { value: 'TENANT', mode: 'ENFORCED', inherited: true } });
            expect(
                screen.getByText(
                    'Die Plattform legt diese Auswahl als Vorgabe fest. Sie sehen sie hier, können sie aber nicht ändern.',
                ),
            ).toBeInTheDocument();
        } finally {
            await i18n.changeLanguage('en');
        }
    });
});

// Code review (#1559): the white panel is only for the conversation-type tile; the calendar card keeps its divider.
describe('look', () => {
    it('is a plain block with a divider unless drawn as a panel', () => {
        const { container, rerender } = render(
            <RecipientScopeControl level="platform" policy={SERVED_DEFAULT} onSave={vi.fn()} />,
        );
        expect(container.querySelector('section')?.className).not.toMatch(/panel/);

        rerender(<RecipientScopeControl level="platform" policy={SERVED_DEFAULT} onSave={vi.fn()} asPanel />);
        expect(container.querySelector('section')?.className).toMatch(/panel/);
    });
});
