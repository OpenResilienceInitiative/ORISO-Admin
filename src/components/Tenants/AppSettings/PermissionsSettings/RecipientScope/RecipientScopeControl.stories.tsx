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
 * Functionality Access, with the same logic as every other setting there (#1756): the lock is the
 * requirement (closed = Vorgabe, open = Anpassbar) and the platform switches it with one click; how
 * far the choice reaches is a row of pills. A Träger admin picks the scope and sees a platform
 * requirement read-only. Every change is saved at once; a failed save says so and shows the saved
 * value again.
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

const pill = (canvas: ReturnType<typeof within>, name: string) => canvas.getByRole('checkbox', { name });
const LOCK = /^Wer kann ausgewählt werden: (Anpassbar|Vorgabe) – /;

/** What TenantService#321 serves while nothing is set anywhere. */
const SERVED_DEFAULT: RecipientScopePolicy = { value: 'AGENCY', mode: 'SUGGESTED', inherited: true };

/** Nothing set anywhere: the served default, centre only, adjustable (open lock). */
export const PlatformDefault: Story = {
    args: { initial: SERVED_DEFAULT },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(pill(canvas, 'Auf die Beratungsstelle begrenzt')).toHaveAttribute('aria-checked', 'true');
        await expect(canvas.getByRole('button', { name: LOCK })).toHaveAttribute('aria-pressed', 'false');
        await expect(canvas.getByText('Standard – noch nicht geändert')).toBeVisible();
        await expect(canvas.queryByRole('radio')).toBeNull();
        await expect(canvas.queryByRole('button', { name: 'Speichern' })).toBeNull();
    },
};

/** TenantService#321 not deployed: read-only with a note, because a save would be ignored. */
export const BackendFieldMissing: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        canvas.getAllByRole('checkbox').forEach((p) => expect(p).toBeDisabled());
        await expect(canvas.getByText('Diese Einstellung ist noch nicht verfügbar.')).toBeVisible();
    },
};

export const OptionPlatformWide: Story = {
    args: { initial: { value: 'PLATFORM', mode: 'SUGGESTED', inherited: false } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(pill(canvas, 'Plattformweit')).toHaveAttribute('aria-checked', 'true');
        await expect(canvas.getByText('Berater:innen können alle Kolleg:innen der Plattform auswählen.')).toBeVisible();
    },
};

export const OptionTraegerWide: Story = {
    args: { initial: { value: 'TENANT', mode: 'SUGGESTED', inherited: false } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(pill(canvas, 'Trägerweit')).toHaveAttribute('aria-checked', 'true');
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
        await expect(pill(canvas, 'Auf die Beratungsstelle begrenzt')).toHaveAttribute('aria-checked', 'true');
        await expect(
            canvas.getByText('Berater:innen können nur Kolleg:innen ihrer eigenen Beratungsstelle auswählen.'),
        ).toBeVisible();
    },
};

/** The platform made the scope binding: the lock is closed and reads "Vorgabe". */
export const PlatformRequirement: Story = {
    args: { initial: { value: 'TENANT', mode: 'ENFORCED', inherited: false } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(
            canvas.getByRole('button', { name: 'Wer kann ausgewählt werden: Vorgabe – Anpassbar machen' }),
        ).toHaveAttribute('aria-pressed', 'true');
        await expect(pill(canvas, 'Trägerweit')).toHaveAttribute('aria-checked', 'true');
    },
};

/** Pick a scope, then close the lock: each change is saved at once and the card follows. */
export const PlatformSavesChoice: Story = {
    args: { initial: SERVED_DEFAULT },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(pill(canvas, 'Plattformweit'));
        await waitFor(() => expect(pill(canvas, 'Plattformweit')).toBeEnabled());
        await userEvent.click(canvas.getByRole('button', { name: LOCK }));
        await waitFor(() =>
            expect(
                canvas.getByRole('button', { name: 'Wer kann ausgewählt werden: Vorgabe – Anpassbar machen' }),
            ).toBeEnabled(),
        );
        await expect(pill(canvas, 'Plattformweit')).toHaveAttribute('aria-checked', 'true');
    },
};

/** Träger admin, platform only recommends: the value is inherited and can be changed; no lock button. */
export const TraegerInheritedAdjustable: Story = {
    args: { level: 'tenant', initial: { value: 'TENANT', mode: 'SUGGESTED', inherited: true } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByText('Von der Plattform geerbt')).toBeVisible();
        await expect(canvas.queryByRole('button', { name: LOCK })).toBeNull();
        await expect(pill(canvas, 'Plattformweit')).toBeEnabled();
    },
};

/** Träger admin with a platform requirement: visible with the closed lock, read-only. */
export const TraegerLocked: Story = {
    args: { level: 'tenant', initial: { value: 'TENANT', mode: 'ENFORCED', inherited: true } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(pill(canvas, 'Trägerweit')).toHaveAttribute('aria-checked', 'true');
        canvas.getAllByRole('checkbox').forEach((p) => expect(p).toBeDisabled());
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
        await userEvent.click(pill(canvas, 'Plattformweit'));
        await expect(
            await findPopup(canvasElement, /Die Einstellung konnte nicht gespeichert werden\./, 'error'),
        ).toHaveTextContent('Berechtigungen');
        await expect(pill(canvas, 'Auf die Beratungsstelle begrenzt')).toHaveAttribute('aria-checked', 'true');
    },
};

/** A slow save: the picked scope shows, pills and lock wait until the server answers. */
export const Saving: Story = {
    args: { pendingSave: true, initial: { value: 'AGENCY', mode: 'SUGGESTED', inherited: false } },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(pill(canvas, 'Trägerweit'));
        await waitFor(() => expect(pill(canvas, 'Trägerweit')).toBeDisabled());
        await expect(pill(canvas, 'Trägerweit')).toHaveAttribute('aria-checked', 'true');
        await expect(canvas.getByRole('button', { name: LOCK })).toBeDisabled();
    },
};

/** Internal group chats are switched off on the tile: visible, not changeable, with the reason. */
export const TileSwitchedOff: Story = {
    args: { disabled: true, initial: SERVED_DEFAULT },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        canvas.getAllByRole('checkbox').forEach((p) => expect(p).toBeDisabled());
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
        await expect(canvas.getByRole('group', { name: 'Recipients for internal group chats' })).toBeVisible();
        await expect(pill(canvas, 'Platform-wide')).toBeEnabled();
        await expect(canvas.getByText('Inherited from the platform')).toBeVisible();
    },
};

/** Platform admin in English, requirement set. */
export const EnglishPlatformRequirement: Story = {
    args: { initial: { value: 'PLATFORM', mode: 'ENFORCED', inherited: false } },
    beforeEach: English.beforeEach,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(
            canvas.getByRole('button', { name: 'Who can be picked: Requirement – Make it adjustable' }),
        ).toHaveAttribute('aria-pressed', 'true');
        await expect(pill(canvas, 'Platform-wide')).toHaveAttribute('aria-checked', 'true');
    },
};

/** Träger admin in English, locked by a platform requirement. */
export const EnglishTraegerLocked: Story = {
    args: { level: 'tenant', initial: { value: 'TENANT', mode: 'ENFORCED', inherited: true } },
    beforeEach: English.beforeEach,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        canvas.getAllByRole('checkbox').forEach((p) => expect(p).toBeDisabled());
        await expect(
            canvas.getByText('The platform sets this as a requirement. You can see it here but not change it.'),
        ).toBeVisible();
    },
};

/** Phone width (390px): nothing overlaps, the pills wrap inside the tile. */
export const Phone390: Story = {
    args: { initial: { value: 'TENANT', mode: 'SUGGESTED', inherited: false } },
    globals: { viewport: { value: 'phone', isRotated: false } },
};

/** Personal dark scheme: card, lock and pills use the same tokens as the other settings. */
export const Dark: Story = {
    args: { initial: { value: 'TENANT', mode: 'ENFORCED', inherited: false } },
    globals: { scheme: 'dark' },
};

/** Phone width, dark scheme, Träger locked by the platform. */
export const PhoneDarkTraegerLocked: Story = {
    args: { level: 'tenant', initial: { value: 'TENANT', mode: 'ENFORCED', inherited: true } },
    globals: { scheme: 'dark', viewport: { value: 'phone', isRotated: false } },
};
