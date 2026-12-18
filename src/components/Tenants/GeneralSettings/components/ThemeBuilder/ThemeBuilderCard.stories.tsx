import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { ThemeBuilder } from './index';
import { walkThroughTileHelp } from '../../../../TileHelp/tileHelpStory.matrix';
import {
    appearanceHandlers,
    appearanceHandlersFor,
    brandedTenant,
    inTheRaster,
    withAppearanceData,
    withAppearanceTenant,
} from '../appearanceStoryHarness.matrix';
import { DARK_SCHEME_GLOBALS, textContrast } from '../../../../../utils/storybook/darkSchemeStory';

const meta = {
    title: 'Settings/Einstellungen/Erscheinungsbild/ThemeBuilderCard',
    id: 'organisms-tenants-appearance-themebuildercard',
    component: ThemeBuilder,
    args: { tenantId: '1' },
    parameters: { layout: 'padded', msw: { handlers: appearanceHandlers } },
    decorators: [(Story) => inTheRaster(Story, 2), withAppearanceData],
} satisfies Meta<typeof ThemeBuilder>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Each colour: name, one line on what it is used for, hex and contrast (#1374). */
export const InTheRaster: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        await waitFor(() =>
            expect(
                canvas.getByText(/^(Aktive Aktionen und markante Akzente|Active actions and prominent accents)$/),
            ).toBeVisible(),
        );
        await expect(
            canvas.getByText(/^(Helle Flächen, Chips und Umrandungen|Light surfaces, chips and borders)$/),
        ).toBeVisible();
        await expect(canvas.getByText(/^(Fehler und Abbrüche|Errors and cancellations)$/)).toBeVisible();
    },
};

export const ReadOnly: Story = { args: { readOnly: true } };

/** A Träger without a stored colour (review on Admin#1764). */
const { primaryColor: _storedColour, ...themingWithoutColour } = brandedTenant.theming;
const noColourTenant = { ...brandedTenant, theming: themingWithoutColour };

/**
 * A Träger without a stored colour opens the editor with an empty "current" phone and a drawn draft
 * phone: the draft starts from the default accent, so the admin sees what saving would give.
 */
export const NoStoredColour: Story = {
    parameters: { msw: { handlers: appearanceHandlersFor(noColourTenant) } },
    decorators: [withAppearanceTenant(noColourTenant)],
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(await within(canvasElement).findByRole('button', { name: /^(Bearbeiten|Edit)$/ }));
        const dialog = await body.findByTestId('theme-editor-dialog');
        await waitFor(() => expect(within(dialog).getAllByTestId('theme-preview-mock')).toHaveLength(1));
        await expect(
            within(dialog).getAllByText(
                /^(Wählen Sie eine Hauptfarbe, um die Vorschau zu sehen\.|Pick a main colour to see the preview\.)$/,
            ),
        ).toHaveLength(1);
    },
};

export const HelpSlideshow: Story = {
    play: async ({ canvasElement }) => walkThroughTileHelp(canvasElement, 3),
};

/**
 * Personal dark scheme (prefers-color-scheme: dark): the colour names, purpose lines and hex codes
 * follow on-surface / on-surface-variant. Hard-coded ink sank to 1.2–1.5:1 on the dark card.
 */
export const DarkScheme: Story = {
    globals: DARK_SCHEME_GLOBALS,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const purpose = await canvas.findByText(
            /^(Aktive Aktionen und markante Akzente|Active actions and prominent accents)$/,
        );
        const row = purpose.closest('[class*="colorSummaryRow"]') as HTMLElement;
        const texts = row.querySelectorAll('[class*="colorLabel"], [class*="colorDescription"], [class*="colorHex"]');
        await expect(texts).toHaveLength(3);
        await expect(Math.min(...[...texts].map(textContrast))).toBeGreaterThanOrEqual(4.5);
    },
};
