import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath the eslint node resolver can't see (resolves for tsc/Vite)
import { expect, userEvent, waitFor, within } from 'storybook/test';
import i18n from '../../../../../i18n';
import { findPopup } from '../../../../../test/storyPopups';
import type { CalendarPolicies } from '../../../../../types/permissionPolicy';
import { CalendarCard } from './CalendarCard';

/**
 * ADR-032 — the "Kalender" tile of Settings → Functionality Access: how far counsellors can show
 * colleagues' calendars (centre, Träger, platform) and whether colleagues also see the advice
 * seeker's username. Both are drawn like every other Funktionszugriff setting: the reach through the
 * shared policy menu, the username switch as the round button with its lock. A change is saved at
 * once; a failed save says so and shows the saved value again.
 *
 * The stories run the tile inside a small harness that behaves like TenantService#365 (a save
 * returns the saved value, or fails).
 */

type Level = 'platform' | 'tenant';

const Harness = ({
    level,
    initial,
    failSave = false,
}: {
    level: Level;
    initial?: CalendarPolicies;
    failSave?: boolean;
}) => {
    const [policies, setPolicies] = useState(initial);
    return (
        <div style={{ maxWidth: 720, padding: 16 }}>
            <CalendarCard
                level={level}
                policies={policies}
                onSave={async (change) => {
                    if (failSave) throw new Error('rejected');
                    setPolicies((current) => ({
                        ...current,
                        ...Object.fromEntries(
                            Object.entries(change).map(([key, value]) => [key, { ...value, inherited: false }]),
                        ),
                    }));
                }}
            />
        </div>
    );
};

const meta = {
    title: 'Settings/Einstellungen/Funktionszugriff/CalendarCard',
    id: 'organisms-permissions-calendarcard',
    component: Harness,
    parameters: { layout: 'padded' },
    args: { level: 'tenant' },
    beforeEach: async () => {
        const previousLanguage = i18n.language;
        await i18n.changeLanguage('de');
        return () => i18n.changeLanguage(previousLanguage);
    },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** What TenantService#365 serves to a Träger while nothing is set anywhere. */
const SERVED_DEFAULT: CalendarPolicies = {
    visibilityScope: { value: 'AGENCY', mode: 'SUGGESTED', inherited: true },
    showAskerUsernames: { value: false, mode: 'SUGGESTED', inherited: true },
};

const reach = (canvasElement: HTMLElement) =>
    within(within(canvasElement).getByTestId('calendar-visibility-scope-control'));
const usernames = (canvasElement: HTMLElement) =>
    within(within(canvasElement).getByTestId('calendar-asker-usernames-control'));
const REACH_MENU = /^Reichweite: Auswahl („Vorgabe oder Empfehlung“ )?öffnen – /;
/** The chosen reach and mode, as the menu (or the read-only button) names it. */
const showsReach = (canvasElement: HTMLElement, entry: string) =>
    reach(canvasElement).getByRole('button', { name: new RegExp(`${entry}$`) });
const usernamesSwitch = (canvasElement: HTMLElement) =>
    usernames(canvasElement).getByRole('button', {
        name: /^Benutzernamen der Ratsuchenden zeigen: (Aktiviert|Deaktiviert)/,
    });

/** Nothing set anywhere: the counselling centre only, usernames hidden, both inherited. */
export const Default: Story = {
    args: { initial: SERVED_DEFAULT },
    play: async ({ canvasElement }) => {
        await expect(showsReach(canvasElement, 'Beratungsstelle · Anpassbar')).toBeEnabled();
        await expect(
            reach(canvasElement).getByText(
                'Wie weit Beratende die Kalender von Kolleg*innen einblenden können. Kolleg*innen sehen nur „belegt“ und die Art des Termins.',
            ),
        ).toBeVisible();
        await expect(usernamesSwitch(canvasElement)).toHaveAttribute('aria-pressed', 'false');
        await expect(within(canvasElement).getAllByText('Von der Plattform geerbt')).toHaveLength(2);
        await expect(within(canvasElement).queryByRole('radio')).toBeNull();
        await expect(within(canvasElement).queryByRole('button', { name: 'Speichern' })).toBeNull();
    },
};

/** The Träger set its own reach and shows usernames: both marked as its own. */
export const TraegerValueSet: Story = {
    args: {
        initial: {
            visibilityScope: { value: 'TENANT', mode: 'SUGGESTED', inherited: false },
            showAskerUsernames: { value: true, mode: 'SUGGESTED', inherited: false },
        },
    },
    play: async ({ canvasElement }) => {
        await expect(showsReach(canvasElement, 'Träger · Anpassbar')).toBeEnabled();
        await expect(usernamesSwitch(canvasElement)).toHaveAttribute('aria-pressed', 'true');
        await expect(within(canvasElement).getAllByText('Von diesem Träger festgelegt')).toHaveLength(2);
    },
};

/** The Träger picks another reach in the menu: saved at once, the tile follows the saved value. */
export const TraegerSavesReach: Story = {
    args: { initial: SERVED_DEFAULT },
    play: async ({ canvasElement }) => {
        const scope = reach(canvasElement);
        await userEvent.click(scope.getByRole('button', { name: REACH_MENU }));
        await expect(within(scope.getByRole('list')).getAllByRole('button')).toHaveLength(3);
        await userEvent.click(scope.getByRole('button', { name: 'Plattform · Anpassbar' }));
        await waitFor(() => expect(scope.getByText('Von diesem Träger festgelegt')).toBeVisible());
        await expect(showsReach(canvasElement, 'Plattform · Anpassbar')).toBeEnabled();
    },
};

/** The platform enforces both: a Träger admin sees them read-only, with the lock and the hint. */
export const PlatformEnforcedLocked: Story = {
    args: {
        initial: {
            visibilityScope: { value: 'TENANT', mode: 'ENFORCED', inherited: true },
            showAskerUsernames: { value: false, mode: 'ENFORCED', inherited: true },
        },
    },
    play: async ({ canvasElement }) => {
        await expect(reach(canvasElement).getByRole('button', { name: 'Reichweite: Träger · Vorgabe' })).toBeDisabled();
        await expect(usernamesSwitch(canvasElement)).toBeDisabled();
        await expect(
            usernames(canvasElement).getByText(/Die Plattform legt diese Einstellung als Vorgabe fest/),
        ).toBeVisible();
    },
};

/** Platform admin: the reach menu offers requirement and adjustable; the username lock is a button. */
export const PlatformRequirement: Story = {
    args: {
        level: 'platform',
        initial: {
            visibilityScope: { value: 'AGENCY', mode: 'SUGGESTED' },
            showAskerUsernames: { value: false, mode: 'ENFORCED' },
        },
    },
    play: async ({ canvasElement }) => {
        await expect(showsReach(canvasElement, 'Beratungsstelle · Anpassbar')).toBeEnabled();
        await expect(
            usernames(canvasElement).getByRole('button', {
                name: 'Benutzernamen der Ratsuchenden zeigen: Vorgabe – Anpassbar machen',
            }),
        ).toHaveAttribute('aria-pressed', 'true');
    },
};

/** Platform admin with the reach menu open: every reach as requirement and as adjustable. */
export const PlatformMenuOpen: Story = {
    args: { level: 'platform', initial: { visibilityScope: { value: 'AGENCY', mode: 'SUGGESTED' } } },
    play: async ({ canvasElement }) => {
        const scope = reach(canvasElement);
        await userEvent.click(scope.getByRole('button', { name: REACH_MENU }));
        await expect(within(scope.getByRole('list')).getAllByRole('button')).toHaveLength(6);
        await expect(scope.getByRole('button', { name: 'Träger · Vorgabe' })).toBeVisible();
    },
};

/** The server rejects the save: the same error as everywhere, and the switch shows the saved value. */
export const SaveFails: Story = {
    args: { failSave: true, initial: SERVED_DEFAULT },
    play: async ({ canvasElement }) => {
        await userEvent.click(usernamesSwitch(canvasElement));
        await expect(
            await findPopup(canvasElement, /Die Einstellung konnte nicht gespeichert werden\./, 'error'),
        ).toHaveTextContent('Berechtigungen');
        await expect(usernamesSwitch(canvasElement)).toHaveAttribute('aria-pressed', 'false');
    },
};

export const English: Story = {
    args: { initial: SERVED_DEFAULT },
    beforeEach: async () => {
        const previousLanguage = i18n.language;
        await i18n.changeLanguage('en');
        return () => i18n.changeLanguage(previousLanguage);
    },
    play: async ({ canvasElement }) => {
        await expect(
            reach(canvasElement).getByRole('button', { name: /Counselling centre · Adjustable$/ }),
        ).toBeVisible();
        await expect(
            usernames(canvasElement).getByRole('button', { name: /^Show advice seekers' usernames: Inactive/ }),
        ).toBeVisible();
    },
};

/** Phone width (390px): nothing overlaps, every label and sentence wraps inside the tile. */
export const Phone390: Story = {
    args: { initial: SERVED_DEFAULT },
    globals: { viewport: { value: 'phone', isRotated: false } },
};

/** Personal dark scheme, platform admin: card, lock and menu button use the shared tokens. */
export const Dark: Story = {
    args: {
        level: 'platform',
        initial: {
            visibilityScope: { value: 'TENANT', mode: 'ENFORCED' },
            showAskerUsernames: { value: true, mode: 'SUGGESTED' },
        },
    },
    globals: { scheme: 'dark' },
};

/** Phone width, dark scheme, Träger locked by the platform. */
export const PhoneDarkLocked: Story = {
    args: {
        initial: {
            visibilityScope: { value: 'TENANT', mode: 'ENFORCED', inherited: true },
            showAskerUsernames: { value: false, mode: 'ENFORCED', inherited: true },
        },
    },
    globals: { scheme: 'dark', viewport: { value: 'phone', isRotated: false } },
};
