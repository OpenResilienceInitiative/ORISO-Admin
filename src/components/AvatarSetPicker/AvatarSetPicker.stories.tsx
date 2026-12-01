import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { M3Button } from '../M3Button';
import { AvatarSetPicker } from './index';
import { type AvatarSetSelection, DEFAULT_AVATAR_SETS } from './avatarSets';

/**
 * ORISO-Admin#1527, checkpoint 1 — the "Avatar-Sets" card for Admin →
 * Einstellungen → Erscheinungsbild. Two pill rows, one per audience; each row
 * previews the same number of sample avatars of the selected set, and the
 * saved set is marked "aktuell". Saving arrives with checkpoint 4.
 */
const meta = {
    component: AvatarSetPicker,
    parameters: { layout: 'padded' },
    args: { value: DEFAULT_AVATAR_SETS, current: DEFAULT_AVATAR_SETS, onChange: fn() },
    decorators: [
        (Story) => (
            <div style={{ maxWidth: 640 }}>
                <Story />
            </div>
        ),
    ],
} satisfies Meta<typeof AvatarSetPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

const Stateful = ({
    initial,
    onChange,
}: {
    initial: AvatarSetSelection;
    onChange?: (next: AvatarSetSelection) => void;
}) => {
    const [value, setValue] = useState(initial);
    return (
        <AvatarSetPicker
            value={value}
            current={initial}
            onChange={(next) => {
                setValue(next);
                onChange?.(next);
            }}
        />
    );
};

/** Nothing chosen yet: both audiences keep the animals, both marked "aktuell". */
export const Default: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('heading', { name: 'Ratsuchende & Gäste' })).toBeVisible();
        await expect(canvas.getByRole('heading', { name: 'Berater:innen' })).toBeVisible();
        await expect(canvas.getAllByRole('checkbox', { name: 'Tiere · aktuell' })).toHaveLength(2);
        await expect(canvas.getAllByTestId('avatar-set-preview-tile')).toHaveLength(16);
        await expect(canvas.getByText('freundliche Katze Mika')).toBeVisible();
    },
};

/** Counsellors only: the initials option exists in their row and not in the advice-seeker row. */
export const CounsellorsUseInitials: Story = {
    args: {
        value: { askers: 'animals', counsellors: 'initials' },
        current: { askers: 'animals', counsellors: 'initials' },
    },
    play: async ({ canvas }) => {
        await expect(canvas.getAllByRole('checkbox', { name: /^Initialen/ })).toHaveLength(1);
        await expect(canvas.getByRole('checkbox', { name: 'Initialen · aktuell' })).toBeChecked();
        await expect(canvas.getByRole('list', { name: 'Initialen' })).toHaveTextContent('MK');
    },
};

/** Picking a new set moves the preview and the sample name; "aktuell" stays on the saved set. */
export const PickAnotherSet: Story = {
    render: (args) => <Stateful initial={DEFAULT_AVATAR_SETS} onChange={args.onChange} />,
    play: async ({ args, canvas, userEvent }) => {
        const geometry = canvas.getAllByRole('checkbox', { name: 'Geometrie' })[0];
        await userEvent.click(geometry);
        await expect(args.onChange).toHaveBeenCalledWith({ askers: 'geometry', counsellors: 'animals' });
        await expect(geometry).toBeChecked();
        await expect(canvas.getByText('Vorschau: Geometrie')).toBeVisible();
        await expect(canvas.getByText('Blauer Kreis 482')).toBeVisible();
        await expect(canvas.getAllByRole('checkbox', { name: 'Tiere · aktuell' })[0]).not.toBeChecked();
    },
};

/** Geometry for advice seekers, persons for counsellors: the pairing Frank named as his likely choice. */
export const GeometryAndPersons: Story = {
    args: { value: { askers: 'geometry', counsellors: 'persons' } },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('list', { name: 'Geometrie' }).children).toHaveLength(8);
        await expect(canvas.getByRole('list', { name: 'Personen' }).children).toHaveLength(8);
        await expect(canvas.getByText('Blauer Kreis 482')).toBeVisible();
    },
};

const tileColours = (canvasElement: HTMLElement, audience: 'askers' | 'counsellors') =>
    Array.from(
        canvasElement.querySelectorAll(`[data-testid="avatar-set-preview-tile"][data-audience="${audience}"]`),
    ).map((tile) => getComputedStyle(tile).backgroundColor);

/**
 * Frank, 1 Dec: counsellors show the configured primary (here a non-default green, so a hardcoded red
 * would fail); advice seekers show a spread of the 52 colours they get in the app, not the primary.
 */
export const PrimaryConfigured: Story = {
    args: { value: { askers: 'geometry', counsellors: 'initials' }, primaryColor: '#0a7a3c' },
    play: async ({ canvasElement }) => {
        await expect(new Set(tileColours(canvasElement, 'counsellors'))).toEqual(new Set(['rgb(10, 122, 60)']));
        const askers = tileColours(canvasElement, 'askers');
        await expect(new Set(askers).size).toBe(8);
        await expect(askers).not.toContain('rgb(10, 122, 60)');
    },
};

/** Without a configured primary, counsellor tiles take the default primary seed, the same in every mode. */
export const NoPrimaryConfigured: Story = {
    args: { value: { askers: 'geometry', counsellors: 'initials' } },
    play: async ({ canvasElement }) => {
        await expect(new Set(tileColours(canvasElement, 'counsellors'))).toEqual(new Set(['rgb(165, 0, 10)']));
    },
};

/** The saved sets are still loading: nothing is marked "aktuell", the pills wait. */
export const LoadingSets: Story = {
    args: { current: undefined, readOnly: true, status: 'loading' },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('status')).toHaveTextContent(/geladen/);
        await expect(canvas.queryByText(/nur Lesezugriff/)).not.toBeInTheDocument();
        await expect(canvas.queryAllByRole('checkbox', { name: /aktuell/ })).toHaveLength(0);
    },
};

/** The read failed: the admin is told so instead of seeing the fallback animals as "aktuell". */
export const LoadError: Story = {
    args: { current: undefined, readOnly: true, status: 'error' },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('alert')).toHaveTextContent(/nicht geladen/);
        await expect(canvas.queryAllByRole('checkbox', { name: /aktuell/ })).toHaveLength(0);
    },
};

/** A Träger admin without appearance editing rights sees the choice but cannot change it. */
export const ReadOnly: Story = {
    args: { readOnly: true },
    play: async ({ args, canvas }) => {
        const pills = canvas.getAllByRole('checkbox');
        await expect(pills.filter((pill) => !(pill as HTMLButtonElement).disabled)).toHaveLength(0);
        await expect(canvas.getByText(/nur Lesezugriff/)).toBeVisible();
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};

/**
 * Checkpoint 4/7: the appearance tab's tile once the admin changed a row. The
 * pills differ from the saved choice ("aktuell"), so the card shows its action
 * row; Speichern writes both audiences to the tenant's theming.
 */
export const UnsavedChange: Story = {
    args: {
        value: { askers: 'geometry', counsellors: 'initials' },
        current: DEFAULT_AVATAR_SETS,
        footer: (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <M3Button variant="text">Abbrechen</M3Button>
                <M3Button variant="filled">Speichern</M3Button>
            </div>
        ),
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('button', { name: 'Speichern' })).toBeVisible();
        await expect(canvas.getByText('Blauer Kreis 482')).toBeVisible();
    },
};
