import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import i18n from '../../../../../i18n';
import type { CalendarPolicies } from '../../../../../types/permissionPolicy';
import { CalendarCard } from './CalendarCard';

// Seam 2: what an admin sees and can do on the "Calendar" tile (ADR-032). Both settings are drawn
// like every other Funktionszugriff setting: the reach through the shared policy menu, the username
// switch as the round button with its lock. Each choice is saved at once; there is no Save button.

afterEach(cleanup);

beforeAll(async () => {
    await i18n.changeLanguage('en');
});

/** What TenantService#365 serves to a Träger while nothing is set anywhere. */
const SERVED_DEFAULT: CalendarPolicies = {
    visibilityScope: { value: 'AGENCY', mode: 'SUGGESTED', inherited: true },
    showAskerUsernames: { value: false, mode: 'SUGGESTED', inherited: true },
};

const USERNAMES = "Show advice seekers' usernames";

const setup = (
    props: {
        level?: 'platform' | 'tenant';
        policies?: CalendarPolicies | null;
        onSave?: () => Promise<unknown>;
    } = {},
) => {
    const onSave = vi.fn(props.onSave ?? (() => Promise.resolve()));
    const user = userEvent.setup();
    render(
        <CalendarCard
            level={props.level ?? 'tenant'}
            policies={'policies' in props ? props.policies : SERVED_DEFAULT}
            onSave={onSave}
        />,
    );
    const reach = within(screen.getByTestId('calendar-visibility-scope-control'));
    const usernames = within(screen.getByTestId('calendar-asker-usernames-control'));
    return { user, onSave, reach, usernames };
};

const usernamesSwitch = (usernames: ReturnType<typeof within>) =>
    usernames.getByRole('button', { name: new RegExp(`^${USERNAMES}: (Active|Inactive)`) });

it('has no radios, no switch toggle, no Adjustable/Requirement tabs and no Save button', () => {
    setup({ level: 'platform' });
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Requirement' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
});

describe('reach', () => {
    it('shows the chosen reach with its sentence, and the help text', () => {
        const { reach } = setup();
        expect(reach.getByText('Reach')).toBeInTheDocument();
        expect(
            reach.getByText('Counsellors can show the calendars of colleagues from their own counselling centre.'),
        ).toBeInTheDocument();
        expect(reach.getByText(/Colleagues only see “busy” and the type of appointment\./)).toBeInTheDocument();
    });

    it('saves only the reach, as soon as it is picked', async () => {
        const { user, onSave, reach } = setup();
        await user.click(reach.getByRole('button', { name: /^Reach: Open choices/ }));
        expect(reach.getByRole('button', { name: 'Provider · Adjustable' })).toHaveAccessibleDescription(
            'Counsellors can show the calendars of colleagues from all counselling centres of their provider.',
        );
        await user.click(reach.getByRole('button', { name: 'Platform · Adjustable' }));
        expect(onSave).toHaveBeenCalledWith({ visibilityScope: { value: 'PLATFORM', mode: 'SUGGESTED' } });
    });

    it('lets the platform admin make it a requirement in the same menu', async () => {
        const { user, onSave, reach } = setup({ level: 'platform' });
        await user.click(reach.getByRole('button', { name: /^Reach: Open requirement/ }));
        await user.click(reach.getByRole('button', { name: 'Provider · Requirement' }));
        expect(onSave).toHaveBeenCalledWith({ visibilityScope: { value: 'TENANT', mode: 'ENFORCED' } });
    });
});

describe('usernames', () => {
    it('is off by default and says it never shows more than the username', () => {
        const { usernames } = setup();
        expect(usernamesSwitch(usernames)).toHaveAttribute('aria-pressed', 'false');
        expect(
            usernames.getByText('When on, colleagues also see the username. Never the topic, notes or content.'),
        ).toBeInTheDocument();
    });

    it('saves only the switch, at once; a Träger keeps it adjustable', async () => {
        const { user, onSave, usernames } = setup();
        expect(usernames.queryByRole('button', { name: /Make it a requirement/ })).not.toBeInTheDocument();
        await user.click(usernamesSwitch(usernames));
        expect(onSave).toHaveBeenCalledWith({ showAskerUsernames: { value: true, mode: 'SUGGESTED' } });
    });

    it('lets the platform admin make it a requirement with the lock', async () => {
        const { user, onSave, usernames } = setup({ level: 'platform' });
        await user.click(usernames.getByRole('button', { name: `${USERNAMES}: Adjustable – Make it a requirement` }));
        expect(onSave).toHaveBeenCalledWith({ showAskerUsernames: { value: false, mode: 'ENFORCED' } });
    });
});

describe('platform requirement on a Träger', () => {
    it('shows both settings read-only, with the lock and the lock hint', () => {
        const { reach, usernames } = setup({
            policies: {
                visibilityScope: { value: 'TENANT', mode: 'ENFORCED', inherited: true },
                showAskerUsernames: { value: true, mode: 'ENFORCED', inherited: true },
            },
        });
        expect(reach.getByRole('button', { name: 'Reach: Provider · Requirement' })).toBeDisabled();
        expect(usernamesSwitch(usernames)).toBeDisabled();
        expect(usernamesSwitch(usernames)).toHaveAttribute('aria-pressed', 'true');
        expect(usernames.getAllByText('Requirement').length).toBeGreaterThan(0);
        expect(usernames.getByText(/The platform sets this as a requirement\./)).toBeInTheDocument();
    });

    it('locks only the enforced one', () => {
        const { reach, usernames } = setup({
            policies: {
                visibilityScope: { value: 'AGENCY', mode: 'SUGGESTED', inherited: true },
                showAskerUsernames: { value: false, mode: 'ENFORCED', inherited: true },
            },
        });
        expect(reach.getByRole('button', { name: /^Reach: Open choices/ })).toBeEnabled();
        expect(usernamesSwitch(usernames)).toBeDisabled();
    });
});

describe('code review (#1756)', () => {
    it('keeps a requirement the Träger stored itself when it switches usernames', async () => {
        const { user, onSave, usernames } = setup({
            policies: { ...SERVED_DEFAULT, showAskerUsernames: { value: false, mode: 'ENFORCED', inherited: false } },
        });
        await user.click(usernamesSwitch(usernames));
        expect(onSave).toHaveBeenCalledWith({ showAskerUsernames: { value: true, mode: 'ENFORCED' } });
    });

    it('gives the username switch back its focus once the save is through', async () => {
        const { user, usernames } = setup();
        await user.click(usernamesSwitch(usernames));
        await waitFor(() => expect(usernamesSwitch(usernames)).toHaveFocus());
    });

    it('marks the reach row as the calendar reach, not the group-chat scope', () => {
        setup();
        expect(document.querySelector('[data-feature-policy="calendarVisibilityScope"]')).not.toBeNull();
        expect(document.querySelector('[data-feature-policy="recipientScope"]')).toBeNull();
    });
});

describe('save failure', () => {
    it('says so in the same words as the other settings and shows the served value again', async () => {
        const { user, usernames } = setup({ onSave: () => Promise.reject(new Error('400')) });
        await user.click(usernamesSwitch(usernames));
        expect(await screen.findByTestId('snackbar')).toHaveTextContent(
            'The setting could not be saved. The last saved value is shown again.',
        );
        await waitFor(() => expect(usernamesSwitch(usernames)).toBeEnabled());
        expect(usernamesSwitch(usernames)).toHaveAttribute('aria-pressed', 'false');
    });
});

describe('backend without the block', () => {
    it('shows the defaults read-only with a note', () => {
        const { reach, usernames } = setup({ policies: undefined });
        expect(reach.getByRole('button', { name: /^Reach: Counselling centre/ })).toBeDisabled();
        expect(usernamesSwitch(usernames)).toBeDisabled();
        expect(screen.getAllByText('This setting is not available yet.')).toHaveLength(2);
    });
});
