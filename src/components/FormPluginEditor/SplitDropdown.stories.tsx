import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves in Storybook/Vite
import { expect, waitFor, within } from 'storybook/test';
import { VersionHistoryIcon } from '../CustomIcons/EditorIcons';
import { illegibleInk } from '../../utils/storybook/legibleText';
import styles from './M3RichTextEditor.module.scss';
import { SplitDropdown } from './SplitDropdown';

const draft = 'Aktuelle Fassung (Entwurf)';

const meta = {
    component: SplitDropdown,
    parameters: { layout: 'padded' },
    decorators: [
        (Story) => (
            <div className={styles.module}>
                <Story />
            </div>
        ),
    ],
    args: {
        icon: <VersionHistoryIcon />,
        label: draft,
        title: 'Versionsverlauf',
        overlayClassName: styles.versionHistoryOverlay,
        menu: { selectable: true, selectedKeys: ['current'], items: [{ key: 'current', label: draft }] },
    },
} satisfies Meta<typeof SplitDropdown>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LegalVersionInDarkMode: Story = {
    globals: { scheme: 'dark', contrast: 'standard' },
    play: async ({ canvas, canvasElement, userEvent }) => {
        const trigger = canvas.getByRole('button', { name: /Versionsverlauf/ });
        await userEvent.tab();
        await expect(trigger).toHaveFocus();
        await userEvent.keyboard('{Enter}');
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');

        const popup = await within(canvasElement.ownerDocument.body).findByRole('menu');
        const selected = within(popup).getByRole('menuitem', { name: draft });
        await expect(selected).toHaveClass('ant-dropdown-menu-item-selected');
        await waitFor(() => expect(illegibleInk(selected)).toEqual([]));

        await userEvent.hover(selected);
        await waitFor(() => expect(illegibleInk(selected)).toEqual([]));
    },
};

export const LegalVersionInLightMode: Story = {
    ...LegalVersionInDarkMode,
    globals: { scheme: 'light', contrast: 'standard' },
};
