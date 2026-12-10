import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import i18n from '../../../../../i18n';
import type { RecipientScopePolicy } from '../../../../../types/permissionPolicy';
import { RecipientScopeControl } from './RecipientScopeControl';

// Seam 2: what an admin sees and can do on the "Internal group chats" tile (#1756, Frank 9 Dec): the
// same logic as every other Funktionszugriff setting. The lock is the requirement (closed = Vorgabe,
// open = Anpassbar) and switches only that; how far the choice reaches is a row of pills. Every
// change is saved at once. Strings are asserted as literals (DE + EN).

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

const pill = (name: string) => screen.getByRole('checkbox', { name });
const pills = () =>
    within(screen.getByRole('group', { name: 'Recipients for internal group chats' })).getAllByRole('checkbox');
const lockButton = () => screen.getByRole('button', { name: /^Who can be picked: (Adjustable|Requirement) – / });

describe('same logic as the other Funktionszugriff settings', () => {
    it('has no radios, no Adjustable/Requirement tabs, no six-entry menu and no Save button', () => {
        setup();
        expect(screen.queryByRole('radio')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Requirement' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Open requirement/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    });

    it('offers the three scopes as pills, the served one selected', () => {
        setup();
        expect(pills().map((p) => p.textContent)).toEqual([
            'Counselling centre only',
            'Provider-wide',
            'Platform-wide',
        ]);
        expect(pill('Counselling centre only')).toHaveAttribute('aria-checked', 'true');
        expect(pill('Platform-wide')).toHaveAttribute('aria-checked', 'false');
    });

    it('shows the open lock and the chosen scope sentence', () => {
        const { container } = setup();
        expect(container.querySelector('[data-icon="lock-open-right-filled"]')).not.toBeNull();
        expect(lockButton()).toHaveAttribute('aria-pressed', 'false');
        expect(
            screen.getByText('Counsellors can only pick colleagues from their own counselling centre.'),
        ).toBeInTheDocument();
    });

    it('says in one line that subset rooms stay members-only', () => {
        setup();
        expect(screen.getByText(/always for their members only/)).toBeInTheDocument();
    });

    it('marks the value as inherited on a Träger, and as the default on the platform', () => {
        const { unmount } = setup({ level: 'tenant', policy: { value: 'TENANT', mode: 'SUGGESTED', inherited: true } });
        expect(screen.getByText('Inherited from the platform')).toBeInTheDocument();
        unmount();
        setup({ level: 'platform', policy: SERVED_DEFAULT });
        expect(screen.getByText('Default – not changed yet')).toBeInTheDocument();
    });

    it('does not claim inheritance for a value the Träger set itself', () => {
        setup({ level: 'tenant', policy: { value: 'PLATFORM', mode: 'SUGGESTED', inherited: false } });
        expect(screen.queryByText('Inherited from the platform')).not.toBeInTheDocument();
        expect(screen.getByText('Set by this provider')).toBeInTheDocument();
    });
});

describe('platform admin', () => {
    it('saves another scope at once and keeps the mode', async () => {
        const { user, onSave } = setup({ policy: { value: 'AGENCY', mode: 'ENFORCED', inherited: false } });
        await user.click(pill('Platform-wide'));
        expect(onSave).toHaveBeenCalledWith({ value: 'PLATFORM', mode: 'ENFORCED' });
    });

    it('makes the scope a requirement with the lock, keeping the scope', async () => {
        const { user, onSave } = setup({ policy: { value: 'TENANT', mode: 'SUGGESTED', inherited: false } });
        await user.click(screen.getByRole('button', { name: 'Who can be picked: Adjustable – Make it a requirement' }));
        expect(onSave).toHaveBeenCalledWith({ value: 'TENANT', mode: 'ENFORCED' });
    });

    it('is never locked, even for a stored requirement', () => {
        setup({ policy: { value: 'TENANT', mode: 'ENFORCED', inherited: true } });
        expect(pill('Platform-wide')).toBeEnabled();
        expect(lockButton()).toHaveAttribute('aria-pressed', 'true');
    });

    it('saves nothing when the scope already in force is picked again', async () => {
        const { user, onSave } = setup();
        await user.click(pill('Counselling centre only'));
        expect(onSave).not.toHaveBeenCalled();
    });
});

describe('Träger admin', () => {
    it('picks the scope; the lock is a status, not a button', async () => {
        const { user, onSave } = setup({ level: 'tenant' });
        expect(screen.queryByRole('button', { name: /Make it a requirement/ })).not.toBeInTheDocument();
        expect(screen.getByText('Adjustable')).toBeInTheDocument();
        await user.click(pill('Provider-wide'));
        expect(onSave).toHaveBeenCalledWith({ value: 'TENANT', mode: 'SUGGESTED' });
    });

    it('keeps a requirement the Träger stored itself', async () => {
        const { user, onSave } = setup({
            level: 'tenant',
            policy: { value: 'AGENCY', mode: 'ENFORCED', inherited: false },
        });
        await user.click(pill('Platform-wide'));
        expect(onSave).toHaveBeenCalledWith({ value: 'PLATFORM', mode: 'ENFORCED' });
    });

    it('sees a platform requirement read-only, with the closed lock', () => {
        const { container } = setup({
            level: 'tenant',
            policy: { value: 'TENANT', mode: 'ENFORCED', inherited: true },
        });
        pills().forEach((p) => expect(p).toBeDisabled());
        expect(pill('Provider-wide')).toHaveAttribute('aria-checked', 'true');
        expect(container.querySelector('[data-testid="LockIcon"]')).not.toBeNull();
        expect(
            screen.getByText('The platform sets this as a requirement. You can see it here but not change it.'),
        ).toBeInTheDocument();
    });
});

describe('backend without the field', () => {
    it.each(['platform', 'tenant'] as const)('is read-only with a note on the %s page, no inherited claim', (level) => {
        setup({ level, policy: undefined });
        pills().forEach((p) => expect(p).toBeDisabled());
        expect(screen.queryByRole('button', { name: /Make it/ })).not.toBeInTheDocument();
        expect(screen.getByText('This setting is not available yet.')).toBeInTheDocument();
        expect(screen.queryByText('Inherited from the platform')).not.toBeInTheDocument();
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
    it('stays visible but cannot change, and says why', () => {
        setup({ disabled: true });
        pills().forEach((p) => expect(p).toBeDisabled());
        expect(screen.getByText('Available only while the card is activated.')).toBeInTheDocument();
    });
});

describe('saving', () => {
    it('shows the picked scope while it is being saved, and waits with further changes', async () => {
        const { user } = setup({
            onSave: () =>
                new Promise<void>(() => {
                    // never settles: the control stays in its saving state
                }),
        });
        await user.click(pill('Platform-wide'));
        expect(pill('Platform-wide')).toHaveAttribute('aria-checked', 'true');
        pills().forEach((p) => expect(p).toBeDisabled());
        expect(lockButton()).toBeDisabled();
    });

    it('says the save failed in the same words as the other settings, and shows the saved value again', async () => {
        const onSave = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(undefined);
        const user = userEvent.setup();
        render(<RecipientScopeControl level="platform" policy={SERVED_DEFAULT} onSave={onSave} />);
        await user.click(pill('Platform-wide'));
        expect(await screen.findByTestId('snackbar')).toHaveTextContent(
            'The setting could not be saved. The last saved value is shown again.',
        );
        expect(pill('Counselling centre only')).toHaveAttribute('aria-checked', 'true');
        await user.click(pill('Platform-wide'));
        await waitFor(() => expect(screen.queryByTestId('snackbar')).not.toBeInTheDocument());
        expect(onSave).toHaveBeenCalledTimes(2);
    });

    it('keeps the error when the page rolls the value back after the rejection', async () => {
        const user = userEvent.setup();
        let rerenderWith: (policy: RecipientScopePolicy) => void = () => undefined;
        const onSave = vi.fn(async (next: Pick<RecipientScopePolicy, 'value' | 'mode'>) => {
            rerenderWith({ ...next, inherited: false });
            throw new Error('400');
        });
        const view = render(<RecipientScopeControl level="platform" policy={SERVED_DEFAULT} onSave={onSave} />);
        rerenderWith = (policy) =>
            view.rerender(<RecipientScopeControl level="platform" policy={policy} onSave={onSave} />);
        await user.click(pill('Platform-wide'));
        await screen.findByTestId('snackbar');
        rerenderWith(SERVED_DEFAULT);
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
        expect(screen.getByTestId('snackbar')).toHaveTextContent('The setting could not be saved.');
    });

    it('gives the focus back to the pill once the save is through', async () => {
        const { user } = setup();
        await user.click(pill('Provider-wide'));
        await waitFor(() => expect(pill('Provider-wide')).toHaveFocus());
    });
});

describe('German', () => {
    it('shows the scopes and the lock in German', async () => {
        await i18n.changeLanguage('de');
        try {
            setup({ level: 'platform' });
            expect(screen.getByRole('checkbox', { name: 'Auf die Beratungsstelle begrenzt' })).toBeInTheDocument();
            expect(screen.getByRole('checkbox', { name: 'Trägerweit' })).toBeInTheDocument();
            expect(screen.getByRole('checkbox', { name: 'Plattformweit' })).toBeInTheDocument();
            expect(
                screen.getByRole('button', { name: 'Wer kann ausgewählt werden: Anpassbar – Als Vorgabe festlegen' }),
            ).toBeInTheDocument();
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

describe('look', () => {
    it('is a plain block with a divider unless drawn as a panel', () => {
        const { container, rerender } = render(
            <RecipientScopeControl level="platform" policy={SERVED_DEFAULT} onSave={vi.fn()} />,
        );
        expect(container.querySelector('section')?.className).not.toMatch(/panel/);
        rerender(<RecipientScopeControl level="platform" policy={SERVED_DEFAULT} onSave={vi.fn()} asPanel />);
        expect(container.querySelector('section')?.className).toMatch(/panel/);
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
