import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
// eslint-disable-next-line import/no-unresolved -- Storybook subpath export
import { expect } from 'storybook/test';
import { GeneralSettingsPage } from '.';
import {
    appearanceHandlers,
    withAppearanceData,
} from '../../../components/Tenants/GeneralSettings/components/appearanceStoryHarness.matrix';
import { setStoryAuth } from '../../../utils/storybook/adminStoryDecorators';
import { contactPersonReadHandlers } from '../../../utils/storybook/contactPersonStoryHandlers';
import { UserRole } from '../../../enums/UserRole';

const meta = {
    title: 'Settings/Einstellungen/Stammdaten & Mehr/Ganze Seite',
    component: GeneralSettingsPage,
    args: { section: 'masterData' },
    // The Träger admin's master data shows the Träger default contact person tile (ORISO-Admin#1534).
    parameters: { layout: 'fullscreen', msw: { handlers: [...contactPersonReadHandlers(), ...appearanceHandlers] } },
    beforeEach: () => setStoryAuth([UserRole.TenantAdmin], 1),
    decorators: [withAppearanceData],
} satisfies Meta<typeof GeneralSettingsPage>;

export default meta;
type Story = StoryObj<typeof meta>;
/** The raster tile a heading belongs to, to compare where the tiles sit. */
const tileOf = (heading: HTMLElement) => heading.closest('[data-admin-card-grid-item]')!.getBoundingClientRect();

/**
 * Träger admin: the Träger information spans two columns (organisation | data protection officer) with the
 * default contact person beside it; name and slogan, form of address and editing rights share the next row.
 * No tile is stretched by a much taller neighbour and no graphic fills a gap. Check at 1440 and 390.
 */
export const MasterData: Story = {
    play: async ({ canvas, canvasElement }) => {
        await expect(await canvas.findByText(/Benennung und Slogan|Name and slogan/i)).toBeVisible();
        const contact = await canvas.findByText(
            /Standard-Ansprechperson|Default contact person for all counselling centres/i,
        );
        await expect(contact).toBeVisible();
        const information = tileOf(await canvas.findByText(/Trägerinformationen|Provider information/i));
        const short = [
            /Benennung und Slogan|Name and slogan/i,
            /^Ansprache$|^Form of address$/i,
            /Bearbeitungsrechte|Editing rights/i,
        ];
        const shortTops = await Promise.all(short.map(async (title) => tileOf(await canvas.findByText(title)).top));

        // The raster is a container query: three columns from a 1020 px wide grid.
        const grid = canvasElement.querySelector('[data-admin-card-grid]');
        if (grid && grid.getBoundingClientRect().width >= 1020) {
            // The two tall tiles share the first row, the short ones the second.
            await expect(tileOf(contact).top).toBe(information.top);
            // The information spans two raster columns, the contact person one, beside it on the right.
            await expect(information.width).toBeGreaterThan(tileOf(contact).width * 1.8);
            await expect(tileOf(contact).left).toBeGreaterThan(information.right);
            await expect(new Set(shortTops).size).toBe(1);
            await expect(shortTops[0]).toBeGreaterThan(information.bottom);
        }
        await expect(canvasElement.querySelector('[data-admin-card-grid-filler]')).toBeNull();
    },
};

/**
 * The same page in a 1440 px wide frame: the raster follows its container, so the three-column layout and the
 * two-column span of the Träger information are measured even in a narrow test browser.
 */
export const MasterDataAt1440: Story = {
    decorators: [
        (Story) => (
            <div style={{ width: 1440 }}>
                <Story />
            </div>
        ),
    ],
    play: async (context) => {
        const grid = await context.canvas.findByText(/Trägerinformationen|Provider information/i);
        await expect(grid.closest('[data-admin-card-grid]')!.getBoundingClientRect().width).toBeGreaterThanOrEqual(
            1020,
        );
        await MasterData.play!(context);
    },
};

/** Platform admin: the three short tiles in one row, starting right under the tab bar. */
export const MasterDataPlatformAdmin: Story = {
    beforeEach: () => setStoryAuth([UserRole.AgencyAdmin, UserRole.TenantAdmin], 0),
    parameters: {
        msw: {
            handlers: [
                // The platform value of the editing-rights switch.
                http.get('*/service/tenantadmin/controls', () =>
                    HttpResponse.json({ allowedPermissionToggles: { appearance: true } }),
                ),
                ...contactPersonReadHandlers(),
                ...appearanceHandlers,
            ],
        },
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByText(/Benennung und Slogan|Name and slogan/i)).toBeVisible();
        await expect(canvas.queryByText(/Trägerinformationen|Provider information/i)).toBeNull();
    },
};
