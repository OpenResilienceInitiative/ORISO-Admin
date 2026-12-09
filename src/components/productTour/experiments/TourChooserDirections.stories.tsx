import type { Meta, StoryObj } from '@storybook/react-vite';
import i18n from '../../../i18n';
import { adminTours } from '../tourDefinitions';
import { groupAdminTours } from '../tourLauncherGroups';
import { DirectionBoard, DirectionHybrid, DirectionList } from './TourChooserDirections';

/** The ten tours a Träger admin sees, with one tour done and one interrupted. */
const groups = groupAdminTours(
    adminTours.filter(({ id }) => id !== 'registration-journeys'),
    [
        { surface: 'admin', tourId: 'tenant-legal-texts', tourVersion: 1, status: 'completed' },
        {
            surface: 'admin',
            tourId: 'counsellor-accounts',
            tourVersion: 1,
            status: 'in_progress',
            currentStepId: 'send',
        },
    ],
);

const meta = {
    title: 'Experiments/ProductTour/TourChooserDirections',
    component: DirectionList,
    args: { groups },
    parameters: { layout: 'fullscreen' },
    async beforeEach() {
        const previous = i18n.language;
        await i18n.changeLanguage('de');
        return async () => {
            await i18n.changeLanguage(previous);
        };
    },
} satisfies Meta<typeof DirectionList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const A_Checklist: Story = { name: 'A · Checkliste' };

export const B_Board: Story = { name: 'B · Tafel', render: (args) => <DirectionBoard {...args} /> };

export const C_Hybrid: Story = { name: 'C · Themen und Liste', render: (args) => <DirectionHybrid {...args} /> };
