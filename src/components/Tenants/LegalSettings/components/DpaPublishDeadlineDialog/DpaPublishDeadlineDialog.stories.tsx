import dayjs from 'dayjs';
import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, fn, waitFor, within } from 'storybook/test';
import { DPA_SIGNING_TIME_ZONE } from '../../../../../utils/dpaSigningDeadline';
import { DpaPublishDeadlineDialog } from './index';

/** Empty required date/time field for both initial publication and renewal. */
const meta = {
    title: 'Settings/Einstellungen/Rechtliches/DpaPublishDeadlineDialog',
    id: 'organisms-legal-dpapublishdeadlinedialog',
    component: DpaPublishDeadlineDialog,
    args: { onConfirm: fn(), onCancel: fn() },
} satisfies Meta<typeof DpaPublishDeadlineDialog>;
export default meta;
type Story = StoryObj<typeof meta>;
export const EmptyDeadline: Story = {};

const openCalendar = async (
    canvasElement: HTMLElement,
    user: Parameters<NonNullable<Story['play']>>[0]['userEvent'],
) => {
    const body = within(canvasElement.ownerDocument.body);
    await user.click(await body.findByRole('button', { name: 'Kalender öffnen' }));
    return within(await body.findByRole('dialog', { name: 'Kalender öffnen' }));
};

export const CalendarOnPhone: Story = {
    globals: { scheme: 'dark', viewport: { value: 'phone', isRotated: false } },
    play: async ({ canvasElement, userEvent }) => {
        const calendar = await openCalendar(canvasElement, userEvent);
        await waitFor(() => expect(calendar.getByRole('button', { current: 'date' })).toHaveFocus());
    },
};

export const CalendarOnTablet: Story = {
    ...CalendarOnPhone,
    globals: { scheme: 'dark', viewport: { value: 'tablet', isRotated: false } },
};

export const ChooseDeadlineWithKeyboard: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const body = within(canvasElement.ownerDocument.body);
        const calendar = await openCalendar(canvasElement, userEvent);
        await waitFor(() => expect(calendar.getByRole('button', { current: 'date' })).toHaveFocus());
        await userEvent.keyboard('{ArrowRight}{Enter}');
        await waitFor(() => expect(body.queryByRole('dialog', { name: 'Kalender öffnen' })).not.toBeInTheDocument());
        const date = body.getByRole('textbox', { name: 'Unterschriftsfrist (Europe/Berlin)' });
        const tomorrow = dayjs().tz(DPA_SIGNING_TIME_ZONE).add(1, 'day');
        await expect(date).toHaveValue(tomorrow.format('DD.MM.YYYY'));
        await userEvent.type(body.getByRole('textbox', { name: 'Uhrzeit' }), '15:30');
        await userEvent.click(body.getByRole('button', { name: 'Veröffentlichen' }));
        await expect(args.onConfirm).toHaveBeenCalledWith(
            dayjs.tz(`${tomorrow.format('YYYY-MM-DD')}T15:30`, DPA_SIGNING_TIME_ZONE).format('YYYY-MM-DDTHH:mm:ssZ'),
        );
    },
};
