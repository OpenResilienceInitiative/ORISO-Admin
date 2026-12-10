import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath the eslint node resolver can't see (resolves for tsc/Vite)
import { expect } from 'storybook/test';
import i18n from '../../../../../i18n';
import { CHAT_TYPE_CARDS } from '../chatTypeCards';
import { PermissionsIntro, type PermissionsIntroCard } from '.';

const toCard = (key: PermissionsIntroCard['key']): PermissionsIntroCard => {
    const def = CHAT_TYPE_CARDS.find((card) => card.key === key)!;
    return { key, name: String(i18n.t(def.titleKey)), Icon: def.Icon, tileKey: def.titleKey };
};

/** A stand-in for the tile the card jumps to, as the real page renders it (`data-search-tile`). */
const TargetTile = ({ tileKey, name }: { tileKey: string; name: string }) => (
    <div data-search-tile={tileKey} style={{ marginTop: 600, padding: 24, border: '1px dashed #888' }}>
        {name}
    </div>
);

/**
 * The page explanation on Einstellungen → Funktionszugriff: one calm overview card per conversation type with the
 * icon of its tile, and the lock legend. Choosing a card scrolls to its tile and highlights it.
 */
const meta = {
    component: PermissionsIntro,
    args: { cards: (['oneOnOne', 'liveChat', 'group', 'groupInternal'] as const).map(toCard) },
} satisfies Meta<typeof PermissionsIntro>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AllConversationTypes: Story = {
    render: (args) => (
        <>
            <PermissionsIntro {...args} />
            {args.cards.map((card) => (
                <TargetTile key={card.key} tileKey={card.tileKey} name={card.name} />
            ))}
        </>
    ),
    play: async ({ canvas, canvasElement, userEvent, args }) => {
        await expect(
            canvas.getByRole('region', { name: String(i18n.t('tenants.permissions.intro.label')) }),
        ).toBeVisible();
        await expect(canvas.getAllByRole('listitem')).toHaveLength(4);
        await expect(canvas.getByText(String(i18n.t('tenants.permissions.intro.legend.enforced')))).toBeVisible();
        const last = args.cards[3];
        await userEvent.click(canvas.getByRole('button', { name: (name) => name.includes(last.name) }));
        const tile = canvasElement.querySelector<HTMLElement>(`[data-search-tile="${last.tileKey}"]`)!;
        await expect(tile).toHaveAttribute('data-search-highlight');
        // The keyboard follows the jump: Tab continues in the chosen tile, not in the overview.
        await expect(tile).toHaveFocus();
    },
};

/** A Beratungsstelle sees only the conversation types its Träger allows. */
export const OnlyMailCounselling: Story = {
    args: { cards: [toCard('oneOnOne')] },
    play: async ({ canvas }) => {
        await expect(canvas.getAllByRole('listitem')).toHaveLength(1);
        await expect(canvas.getByRole('button', { name: /Mail/ })).toBeVisible();
    },
};
