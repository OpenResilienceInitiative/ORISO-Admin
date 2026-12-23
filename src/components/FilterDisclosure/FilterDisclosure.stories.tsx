import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, waitFor } from 'storybook/test';
import { FilterDisclosure } from '.';
import { horizontalOverflow } from '../../utils/storybook/horizontalOverflow';
import { PHONE_TEXT_200_GLOBALS, expectRootTextAt200 } from '../../utils/storybook/textScaleStory';

/**
 * One "Filter" button above a list instead of a row of always-visible dropdowns (Admin#1510).
 * The search stays next to it; the filters fold out below. The button counts the active filters.
 */
const meta = {
    title: 'Molecules/FilterDisclosure',
    component: FilterDisclosure,
    parameters: { layout: 'padded' },
    args: {
        groupLabel: 'Liste filtern',
        leading: <input aria-label="Suche" placeholder="Suche" />,
        trailing: <button type="button">Neu</button>,
        children: (
            <>
                <select aria-label="Träger" />
                <select aria-label="Beratungsstelle" />
            </>
        ),
    },
} satisfies Meta<typeof FilterDisclosure>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Closed: only search, the button and the actions; the filters are not in the page. */
export const Closed: Story = {
    play: async ({ canvas, userEvent }) => {
        const button = canvas.getByRole('button', { name: /^Filter/ });
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(canvas.queryByRole('combobox', { name: 'Träger' })).toBeNull();
        await userEvent.click(button);
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await expect(canvas.getByRole('group', { name: 'Liste filtern' })).toBeVisible();
        await expect(canvas.getByRole('combobox', { name: 'Träger' })).toBeVisible();
    },
};

/** Open on load, e.g. when a filter came in through the URL. */
export const Open: Story = {
    args: { defaultOpen: true },
    play: async ({ canvas }) => {
        await expect(canvas.getByRole('button', { name: /^Filter/ })).toHaveAttribute('aria-expanded', 'true');
        await expect(canvas.getByRole('combobox', { name: 'Beratungsstelle' })).toBeVisible();
    },
};

/** Two filters set: the closed button still says so. */
export const WithActiveFilters: Story = {
    args: { activeCount: 2 },
    play: async ({ canvas }) => {
        await waitFor(() => expect(canvas.getByRole('button', { name: /^Filter/ })).toHaveAccessibleName(/2/));
    },
};

/**
 * 200 % text on a 390px phone (ORISO-Admin#1742): the Beratende list puts two actions in the trailing
 * slot. They wrap below the search instead of pushing "+ Neu" past the screen edge.
 */
export const TextSize200Phone: Story = {
    args: {
        // Like the Beratende toolbar: a wrapping action group whose pills keep their label on one line.
        trailing: (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {['Zu Einladungen →', '+ Neu'].map((label) => (
                    <button
                        key={label}
                        type="button"
                        style={{
                            height: '3.5rem',
                            padding: '0 20px',
                            font: '500 1rem/1.5rem Inter',
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {label}
                    </button>
                ))}
            </div>
        ),
    },
    globals: PHONE_TEXT_200_GLOBALS,
    play: async ({ canvas, canvasElement }) => {
        await expectRootTextAt200();
        await expect(canvas.getByRole('button', { name: '+ Neu' })).toBeVisible();
        await expect(horizontalOverflow(canvasElement)).toEqual([]);
    },
};
