import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- Storybook 10 subpath export is not resolved by ESLint.
import { expect, userEvent, within } from 'storybook/test';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import { CollapsibleTile } from './index';
import { horizontalOverflow } from '../../utils/storybook/horizontalOverflow';
import { PHONE_TEXT_200_GLOBALS, expectRootTextAt200 } from '../../utils/storybook/textScaleStory';

const meta = {
    title: 'Molecules/CollapsibleTile',
    component: CollapsibleTile,
    parameters: { layout: 'padded' },
    args: {
        icon: <DescriptionOutlinedIcon />,
        title: 'Impressum der Beratungsstelle',
        status: 'Veröffentlicht',
        children: <p style={{ margin: 0, padding: 16 }}>Der Inhalt der Kachel, zum Beispiel ein Dokument-Editor.</p>,
    },
} satisfies Meta<typeof CollapsibleTile>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Folded up: icon, title, state and chevron. The body is not even mounted yet. */
export const Closed: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const header = canvas.getByRole('button', { name: /Impressum der Beratungsstelle/ });
        await expect(header).toHaveAttribute('aria-expanded', 'false');
        await expect(canvas.queryByText(/Der Inhalt der Kachel/)).toBeNull();
        await userEvent.click(header);
        await expect(header).toHaveAttribute('aria-expanded', 'true');
        await expect(canvas.getByText(/Der Inhalt der Kachel/)).toBeVisible();
    },
};

export const Open: Story = { args: { defaultOpen: true } };

/** The state chip turns red when something is missing. */
export const NeedsAttention: Story = { args: { status: 'Noch leer', statusTone: 'attention' } };

export const WithoutStatus: Story = { args: { status: undefined } };

export const LongTitle: Story = {
    args: { title: 'Kontaktdaten Verantwortlicher für die Datenverarbeitung der Beratungsstelle', defaultOpen: true },
    globals: { viewport: { value: 'phone', isRotated: false } },
};

const box = (element: Element | null) => {
    if (!element) throw new Error('missing element');
    return element.getBoundingClientRect();
};

/**
 * Desktop and tablet (Frank, 30 Nov 2026, ORISO-Admin#1208): open or folded, the header stays one
 * row — icon left, title, the state chip at the right, chevron — so opening a tile moves nothing.
 */
export const OpenKeepsTheRowOnWideScreens: Story = {
    args: { status: 'Angaben fehlen', statusTone: 'attention' },
    play: async ({ canvasElement, step }) => {
        const canvas = within(canvasElement);
        const header = canvas.getByRole('button', { name: /Impressum der Beratungsstelle/ });
        const icon = canvasElement.querySelector('[data-collapsible-tile-icon]');
        const title = canvasElement.querySelector('[data-collapsible-tile-title]');
        const chip = canvas.getByText('Angaben fehlen');
        const folded = { icon: box(icon), title: box(title) };

        await step('open: the same row, nothing moved', async () => {
            await userEvent.click(header);
            await expect(header).toHaveAttribute('aria-expanded', 'true');
            await expect(Math.abs(box(icon).left - folded.icon.left)).toBeLessThan(1);
            await expect(Math.abs(box(title).top - folded.title.top)).toBeLessThan(1);
            await expect(box(icon).right).toBeLessThanOrEqual(box(title).left);
        });

        await step('the state chip sits at the right, apart from the title', async () => {
            await expect(box(chip).left).toBeGreaterThanOrEqual(box(title).right);
            await expect(box(header).right - box(chip).right).toBeLessThan(96);
        });
    },
};

export const OpenKeepsTheRowOnWideScreensDark: Story = {
    ...OpenKeepsTheRowOnWideScreens,
    globals: { scheme: 'dark' },
};

/**
 * Phone only: open, the icon sits centred above the title like a card head; folded, it slides to
 * the left of the title into one row. With reduced motion it just jumps.
 */
export const IconSlidesWhenFolding: Story = {
    args: { defaultOpen: true },
    globals: { viewport: { value: 'phone', isRotated: false } },
    play: async ({ canvasElement, step }) => {
        const canvas = within(canvasElement);
        const header = canvas.getByRole('button', { name: /Impressum der Beratungsstelle/ });
        const icon = () => canvasElement.querySelector('[data-collapsible-tile-icon]');
        const title = () => canvasElement.querySelector('[data-collapsible-tile-title]');
        // Wait for the slide itself, not a fixed delay: on a loaded runner a 320ms animation can
        // still be running after 400ms, and the boxes would be measured mid-slide.
        const settle = async () => {
            const running = [icon(), title()].flatMap((element) => element?.getAnimations() ?? []);
            await Promise.all(running.map((animation) => animation.finished));
        };

        await step('open: icon centred above the title', async () => {
            await expect(box(icon()).bottom).toBeLessThanOrEqual(box(title()).top + 1);
            const iconCentre = box(icon()).left + box(icon()).width / 2;
            const titleCentre = box(title()).left + box(title()).width / 2;
            await expect(Math.abs(iconCentre - titleCentre)).toBeLessThan(4);
        });

        await step('folded: icon left of the title, in one row', async () => {
            await userEvent.click(header);
            await settle();
            await expect(header).toHaveAttribute('aria-expanded', 'false');
            await expect(box(icon()).right).toBeLessThanOrEqual(box(title()).left);
            await expect(
                Math.abs(box(icon()).top + box(icon()).height / 2 - (box(title()).top + box(title()).height / 2)),
            ).toBeLessThan(8);
        });

        await step('open again: back on top', async () => {
            await userEvent.click(header);
            await settle();
            await expect(box(icon()).bottom).toBeLessThanOrEqual(box(title()).top + 1);
        });
    },
};

/**
 * A folded document tile in a card narrower than its title, in a window wider than the 860px stack
 * breakpoint: the state chip and chevron keep their own track and never run into the title.
 */
export const DocumentTileNarrowCard: Story = {
    args: {
        documentMotion: true,
        title: 'Auftragsverarbeitungsvertrag zwischen Träger und Beratungsstelle mit allen Anlagen',
        status: 'Entwurf, nicht veröffentlicht',
    },
    decorators: [
        (Story) => (
            <div style={{ width: 420 }}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvasElement }) => {
        const tile = canvasElement.querySelector<HTMLElement>('[data-collapsible-tile]')!;
        const title = tile.querySelector<HTMLElement>('[data-collapsible-tile-title]')!;
        const chip = within(tile).getByText('Entwurf, nicht veröffentlicht');
        const header = within(tile).getByRole('button', { name: /Auftragsverarbeitungsvertrag/ });
        await expect(header).toHaveAttribute('aria-expanded', 'false');
        const titleBox = title.getBoundingClientRect();
        const chipBox = chip.getBoundingClientRect();
        const apart = chipBox.left >= titleBox.right || chipBox.top >= titleBox.bottom;
        await expect(apart).toBe(true);
        await expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth + 1);
    },
};

/**
 * 200 % text on a 390px phone (ORISO-Admin#1742): an open document tile whose body holds a tool row wider
 * than the phone. The body takes the tile's width and the row scrolls inside it; before,
 * the grid track grew to the content and the legal page scrolled sideways.
 */
export const DocumentTileText200Phone: Story = {
    args: {
        documentMotion: true,
        defaultOpen: true,
        title: 'Datenschutzerklärung',
        children: (
            <div style={{ padding: 16 }}>
                <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
                    {['Fett', 'Kursiv', 'Liste', 'Link', 'Platzhalter', 'Rückgängig'].map((label) => (
                        <button key={label} type="button" style={{ flex: '0 0 auto' }}>
                            {label}
                        </button>
                    ))}
                </div>
                <p>Bitte bestätigen Sie die Datenschutzerklärung.</p>
            </div>
        ),
    },
    globals: PHONE_TEXT_200_GLOBALS,
    play: async ({ canvasElement }) => {
        const body = canvasElement.querySelector<HTMLElement>('[data-collapsible-tile-body]')!;
        await expectRootTextAt200();
        await expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth + 1);
        await expect(horizontalOverflow(canvasElement)).toEqual([]);
    },
};
