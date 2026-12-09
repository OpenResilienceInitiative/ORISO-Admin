import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath the eslint node resolver can't see (resolves for tsc/Vite)
import { expect, userEvent, waitFor, within } from 'storybook/test';
import i18n from '../../../../../i18n';
import { findPopup } from '../../../../../test/storyPopups';
import type { RecipientScopePolicy } from '../../../../../types/permissionPolicy';
import { RecipientScopeControl } from './RecipientScopeControl';

/**
 * ORISO-Admin#1215 — "Who can be picked" on the Internal group chats tile of Settings →
 * Functionality Access, drawn like every other setting there: one card with the status and its
 * lock, and the shared policy menu. The platform admin picks scope × Adjustable/Requirement in one
 * step; a Träger admin picks the scope and sees a platform requirement read-only. A pick is saved
 * at once, as everywhere on the page; a failed save says so and shows the saved value again.
 *
 * The stories run the presentational control inside a small harness that behaves like the server
 * (a save returns the saved value, or fails). The real tile is in RecipientScopeTile.stories.tsx.
 */

type Level = 'platform' | 'tenant';

const Harness = ({
    level,
    initial,
    failSave = false,
    pendingSave = false,
    disabled = false,
}: {
    level: Level;
    initial?: RecipientScopePolicy;
    failSave?: boolean;
    /** The save never answers, so the control stays in its saving state. */
    pendingSave?: boolean;
    disabled?: boolean;
}) => {
    const [policy, setPolicy] = useState(initial);
    return (
        <div style={{ maxWidth: 361, padding: 16, background: 'var(--m3-surface-container-high, #eae7e8)' }}>
            <RecipientScopeControl
                level={level}
                policy={policy}
                disabled={disabled}
                onSave={async (next) => {
                    if (pendingSave) {
                        await new Promise<void>(() => {
                            // never settles: the control stays in its saving state
                        });
                    }
                    if (failSave) throw new Error('rejected');
                    setPolicy({ ...next, inherited: false });
                }}
            />
        </div>
    );
};

const meta = {
    title: 'Settings/Einstellungen/Funktionszugriff/RecipientScopeControl',
    id: 'organisms-permissions-recipientscopecontrol',
    component: Harness,
    parameters: { layout: 'padded' },
    args: { level: 'platform' },
    // German is the product's primary language; the English story switches it back.
    beforeEach: async () => {
        const previousLanguage = i18n.language;
        await i18n.changeLanguage('de');
        return () => i18n.changeLanguage(previousLanguage);
    },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

const MENU = /^Wer kann ausgewählt werden: Auswahl („Vorgabe oder Empfehlung“ )?öffnen – /;
const menu = (canvas: ReturnType<typeof within>) => canvas.getByRole('button', { name: MENU });
/** The chosen scope and mode, as the menu (or the read-only button) names it. */
const shows = (canvas: ReturnType<typeof within>, entry: string) =>
    canvas.getByRole('button', { name: new RegExp(`${entry}$`) });

/** What TenantService#321 serves while nothing is set anywhere. */
const SERVED_DEFAULT: RecipientScopePolicy = { value: 'AGENCY', mode: 'SUGGESTED', inherited: true };

/** Nothing set anywhere: the served default, centre only, adjustable (open lock). */
export const PlatformDefault: Story = {
    args: { initial: SERVED_DEFAULT },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(shows(canvas, 'Auf die Beratungsstelle begrenzt · Anpassbar')).toBeEnabled();
        await expect(canvas.getByText('Anpassbar')).toBeVisible();
        await expect(canvas.getByText('Standard – noch nicht geändert')).toBeVisible();
        await expect(canvas.queryByRole('radio')).toBeNull();
        await expect(canvas.queryByRole('button', { name: 'Speichern' })).toBeNull();
    },
};

/** The shared policy menu, open: every scope as requirement and as adjustable, with its sentence. */
export const PlatformMenuOpen: Story = {
    args: { initial: SERVED_DEFAULT },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(menu(canvas));
        await expect(within(canvas.getByRole('list')).getAllByRole('button')).toHaveLength(6);
        await expect(canvas.getByRole('button', { name: 'Trägerweit · Vorgabe' })).toHaveAccessibleDescription(
            'Berater:innen können Kolleg:innen ihres eigenen Trägers aus allen Beratungsstellen auswählen.',
        );
    },
};

/** TenantService#321 not deployed: read-only with a note, because a save would be ignored. */
export const BackendFieldMissing: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(shows(canvas, 'Auf die Beratungsstelle begrenzt · Anpassbar')).toBeDisabled();
        await expect(canvas.getByText('Diese Einstellung ist noch nicht verfügbar.')).toBeVisible();
    },
};

export const OptionPlatformWide: Story = {
    args: { initial: { value: 'PLATFORM', mode: 'SUGGESTED', inherited: false } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(shows(canvas, 'Plattformweit · Anpassbar')).toBeEnabled();
        await expect(canvas.getByText('Berater:innen können alle Kolleg:innen der Plattform auswählen.')).toBeVisible();
    },
};

export const OptionTraegerWide: Story = {
    args: { initial: { value: 'TENANT', mode: 'SUGGESTED', inherited: false } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(shows(canvas, 'Trägerweit · Anpassbar')).toBeEnabled();
        await expect(
            canvas.getByText(
                'Berater:innen können Kolleg:innen ihres eigenen Trägers aus allen Beratungsstellen auswählen.',
            ),
        ).toBeVisible();
    },
};

export const OptionCentreOnly: Story = {
    args: { initial: { value: 'AGENCY', mode: 'SUGGESTED', inherited: false } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(shows(canvas, 'Auf die Beratungsstelle begrenzt · Anpassbar')).toBeEnabled();
        await expect(
            canvas.getByText('Berater:innen können nur Kolleg:innen ihrer eigenen Beratungsstelle auswählen.'),
        ).toBeVisible();
    },
};

/** The platform made the scope binding: the status shows the closed lock and "Vorgabe". */
export const PlatformRequirement: Story = {
    args: { initial: { value: 'TENANT', mode: 'ENFORCED', inherited: false } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(shows(canvas, 'Trägerweit · Vorgabe')).toBeEnabled();
        await expect(canvas.getByText('Vorgabe')).toBeVisible();
        await expect(canvasElement.querySelector('[data-testid="LockIcon"]')).not.toBeNull();
    },
};

/** Pick a scope as a requirement in the menu: it is saved at once and the card follows. */
export const PlatformSavesChoice: Story = {
    args: { initial: SERVED_DEFAULT },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(menu(canvas));
        await userEvent.click(canvas.getByRole('button', { name: 'Plattformweit · Vorgabe' }));
        await waitFor(() => expect(shows(canvas, 'Plattformweit · Vorgabe')).toBeEnabled());
        await expect(canvas.getByText('Vorgabe')).toBeVisible();
    },
};

/** Träger admin, platform only recommends: the value is inherited, and can be changed. */
export const TraegerInheritedAdjustable: Story = {
    args: { level: 'tenant', initial: { value: 'TENANT', mode: 'SUGGESTED', inherited: true } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Von der Plattform geerbt')).toBeVisible();
        await userEvent.click(menu(canvas));
        // A Träger picks the scope only; nothing below it stores a requirement.
        await expect(within(canvas.getByRole('list')).getAllByRole('button')).toHaveLength(3);
        await expect(canvas.queryByRole('button', { name: /· Vorgabe$/ })).toBeNull();
    },
};

/** Träger admin with a platform requirement: visible with the lock, read-only. */
export const TraegerLocked: Story = {
    args: { level: 'tenant', initial: { value: 'TENANT', mode: 'ENFORCED', inherited: true } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(
            canvas.getByRole('button', { name: 'Wer kann ausgewählt werden: Trägerweit · Vorgabe' }),
        ).toBeDisabled();
        await expect(canvas.queryByRole('button', { name: MENU })).toBeNull();
        await expect(canvas.getByText(/Die Plattform legt diese Auswahl als Vorgabe fest/)).toBeVisible();
    },
};

/** Träger admin who chose their own value. */
export const TraegerOwnValue: Story = {
    args: { level: 'tenant', initial: { value: 'PLATFORM', mode: 'SUGGESTED', inherited: false } },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).getByText('Von diesem Träger festgelegt')).toBeVisible();
    },
};

/** The server rejects the save: the same error as every other setting, and the saved value shows again. */
export const SaveFails: Story = {
    args: { failSave: true, initial: SERVED_DEFAULT },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(menu(canvas));
        await userEvent.click(canvas.getByRole('button', { name: 'Plattformweit · Anpassbar' }));
        await expect(
            await findPopup(canvasElement, /Die Einstellung konnte nicht gespeichert werden\./, 'error'),
        ).toHaveTextContent('Berechtigungen');
        await expect(shows(canvas, 'Auf die Beratungsstelle begrenzt · Anpassbar')).toBeEnabled();
    },
};

/** A slow save: the menu waits until the server answers. */
export const Saving: Story = {
    args: { pendingSave: true, initial: { value: 'AGENCY', mode: 'SUGGESTED', inherited: false } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(menu(canvas));
        await userEvent.click(canvas.getByRole('button', { name: 'Trägerweit · Vorgabe' }));
        await waitFor(() => expect(menu(canvas)).toBeDisabled());
    },
};

/** Internal group chats are switched off on the tile: visible, not changeable, with the reason. */
export const TileSwitchedOff: Story = {
    args: { disabled: true, initial: SERVED_DEFAULT },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(menu(canvas)).toBeDisabled();
        await expect(canvas.getByText('Nur verfügbar, wenn die Karte aktiviert ist.')).toBeVisible();
    },
};

export const English: Story = {
    args: { level: 'tenant', initial: { value: 'AGENCY', mode: 'SUGGESTED', inherited: true } },
    beforeEach: async () => {
        const previousLanguage = i18n.language;
        await i18n.changeLanguage('en');
        return () => i18n.changeLanguage(previousLanguage);
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Who can be picked')).toBeVisible();
        await expect(shows(canvas, 'Counselling centre only · Adjustable')).toBeEnabled();
        await expect(canvas.getByText('Inherited from the platform')).toBeVisible();
    },
};

/** Platform admin in English, requirement set. */
export const EnglishPlatformRequirement: Story = {
    args: { initial: { value: 'PLATFORM', mode: 'ENFORCED', inherited: false } },
    beforeEach: English.beforeEach,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(shows(canvas, 'Platform-wide · Requirement')).toBeEnabled();
        await expect(canvas.getByText('Counsellors can pick any colleague on the platform.')).toBeVisible();
    },
};

/** Träger admin in English, locked by a platform requirement. */
export const EnglishTraegerLocked: Story = {
    args: { level: 'tenant', initial: { value: 'TENANT', mode: 'ENFORCED', inherited: true } },
    beforeEach: English.beforeEach,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(shows(canvas, 'Provider-wide · Requirement')).toBeDisabled();
        await expect(
            canvas.getByText('The platform sets this as a requirement. You can see it here but not change it.'),
        ).toBeVisible();
    },
};

/** Phone width (390px): nothing overlaps, every label and sentence wraps inside the tile. */
export const Phone390: Story = {
    args: { initial: { value: 'TENANT', mode: 'SUGGESTED', inherited: false } },
    globals: { viewport: { value: 'phone', isRotated: false } },
};

/** Personal dark scheme: the card, lock and menu button use the same tokens as the other settings. */
export const Dark: Story = {
    args: { initial: { value: 'TENANT', mode: 'ENFORCED', inherited: false } },
    globals: { scheme: 'dark' },
};

/** Phone width, dark scheme, Träger locked by the platform. */
export const PhoneDarkTraegerLocked: Story = {
    args: { level: 'tenant', initial: { value: 'TENANT', mode: 'ENFORCED', inherited: true } },
    globals: { scheme: 'dark', viewport: { value: 'phone', isRotated: false } },
};
