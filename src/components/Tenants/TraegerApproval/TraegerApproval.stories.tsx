import type { Meta, StoryObj } from '@storybook/react-vite';
import { TraegerApproval } from './index';

/**
 * T-W12: a Träger from public onboarding waits for the platform operator. Shown above the status
 * card in Träger → Allgemein. Approved Träger (and older backends) show nothing.
 */
const meta = {
    title: 'Molecules/Tenants/TraegerApproval',
    component: TraegerApproval,
    args: { tenantId: 8, approved: false, canApprove: true },
    parameters: { layout: 'padded' },
} satisfies Meta<typeof TraegerApproval>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The platform admin sees why the Träger is hidden from askers and can approve it. */
export const PlatformAdmin: Story = {};

/** The Träger's own admin only learns that it waits; there is no button. */
export const TraegerAdmin: Story = { args: { canApprove: false } };

/** Approved: nothing is rendered. */
export const Approved: Story = { args: { approved: true } };
