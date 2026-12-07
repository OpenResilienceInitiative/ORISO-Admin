import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- Storybook subpath export.
import { expect, fn } from 'storybook/test';
import { ThemeProvider } from '@mui/material/styles';
import { orisoMuiTheme } from '../../../theme/orisoMuiTheme';
import type { SessionPolicyChange, SessionPolicySettings } from '../../../types/SessionPolicySettings';
import { CardGrid } from '../../CardGrid';
import { SessionPolicySettingsCard } from '.';

const defaults: SessionPolicySettings = {
    asker: { inactivityMinutes: 30, staySignedInEnabled: false, staySignedInMaxDays: 30 },
    consultant: { inactivityMinutes: 30, staySignedInEnabled: false, staySignedInMaxDays: 30 },
    revision: 0,
};
const changed: SessionPolicySettings = {
    asker: { inactivityMinutes: 60, staySignedInEnabled: true, staySignedInMaxDays: 180 },
    consultant: { inactivityMinutes: 30, staySignedInEnabled: true, staySignedInMaxDays: 14 },
    revision: 4,
};
const system = { changedByName: null, effectiveFrom: '2026-11-21T09:00:00Z' };
const history: SessionPolicyChange[] = [
    { userType: 'asker', setting: 'inactivityMinutes', oldValue: null, newValue: '30', ...system },
    { userType: 'asker', setting: 'staySignedInEnabled', oldValue: null, newValue: 'false', ...system },
    { userType: 'asker', setting: 'staySignedInMaxDays', oldValue: null, newValue: '30', ...system },
    { userType: 'consultant', setting: 'inactivityMinutes', oldValue: null, newValue: '30', ...system },
    { userType: 'consultant', setting: 'staySignedInEnabled', oldValue: null, newValue: 'false', ...system },
    { userType: 'consultant', setting: 'staySignedInMaxDays', oldValue: null, newValue: '30', ...system },
    {
        userType: 'asker',
        setting: 'inactivityMinutes',
        oldValue: '30',
        newValue: '60',
        changedByName: 'Platform Admin',
        effectiveFrom: '2026-12-01T10:00:00Z',
    },
    {
        userType: 'asker',
        setting: 'staySignedInEnabled',
        oldValue: 'false',
        newValue: 'true',
        changedByName: 'Platform Admin',
        effectiveFrom: '2026-12-01T10:00:00Z',
    },
    {
        userType: 'asker',
        setting: 'staySignedInMaxDays',
        oldValue: '30',
        newValue: '180',
        changedByName: 'Platform Admin',
        effectiveFrom: '2026-12-01T10:00:00Z',
    },
    {
        userType: 'consultant',
        setting: 'staySignedInEnabled',
        oldValue: 'false',
        newValue: 'true',
        changedByName: 'Second Admin',
        effectiveFrom: '2026-12-03T08:15:00Z',
    },
    {
        userType: 'consultant',
        setting: 'staySignedInMaxDays',
        oldValue: '30',
        newValue: '14',
        changedByName: 'Second Admin',
        effectiveFrom: '2026-12-03T08:15:00Z',
    },
];

/**
 * ORISO-Admin#1623: inactivity sign-out and "stay signed in" per user type, with the change log.
 * Platform admins only; an organisation admin never gets this card.
 */
const meta = {
    title: 'Settings/Einstellungen/Globale Konfigurationen/SessionPolicySettingsCard',
    id: 'organisms-globalsettings-sessionpolicysettingscard',
    component: SessionPolicySettingsCard,
    decorators: [
        (Story, { parameters }) => (
            <ThemeProvider theme={orisoMuiTheme}>
                <div style={{ maxWidth: parameters.tileWidth ?? 840 }}>
                    <Story />
                </div>
            </ThemeProvider>
        ),
    ],
    args: {
        data: changed,
        history,
        isLoading: false,
        isSaving: false,
        onSave: fn(),
    },
} satisfies Meta<typeof SessionPolicySettingsCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Values changed twice: the log shows what applies now and what applied before. */
export const Default: Story = {};

/** As delivered: 30 minutes, "stay signed in" off, nothing in the log yet. */
export const DefaultsNeverChanged: Story = { args: { data: defaults, history: [] } };

export const Loading: Story = { args: { data: undefined, history: undefined, isLoading: true } };

export const LoadError: Story = { args: { data: undefined, history: undefined, error: new Error('network') } };

export const HistoryLoading: Story = { args: { history: undefined, isHistoryLoading: true } };

export const HistoryError: Story = { args: { history: undefined, historyError: new Error('network') } };

/** The days only appear once "stay signed in" is offered to that user type. */
export const DaysFollowTheSwitch: Story = {
    args: { data: defaults, history: [] },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: /edit|bearbeiten/i }));
        await expect(canvas.queryByRole('spinbutton', { name: /at most|höchstens/i })).toBeNull();
        await userEvent.click(canvas.getAllByRole('switch')[0]);
        await expect(canvas.getByRole('spinbutton', { name: /at most|höchstens/i })).toHaveValue(30);
    },
};

export const SaveSixMonthsForAdviceSeekers: Story = {
    args: { data: defaults, history: [] },
    play: async ({ canvas, userEvent, args }) => {
        await userEvent.click(canvas.getByRole('button', { name: /edit|bearbeiten/i }));
        await userEvent.click(canvas.getAllByRole('switch')[0]);
        const [askerDays] = canvas.getAllByRole('spinbutton', { name: /at most|höchstens/i });
        await userEvent.clear(askerDays);
        await userEvent.type(askerDays, '180');
        await userEvent.click(canvas.getByRole('button', { name: /save|speichern/i }));
        await expect(args.onSave).toHaveBeenCalledWith(
            {
                asker: { inactivityMinutes: 30, staySignedInEnabled: true, staySignedInMaxDays: 180 },
                consultant: defaults.consultant,
                revision: 0,
            },
            expect.anything(),
        );
    },
};

/** 45 minutes is no step of 30: the card says so and does not save. */
export const RefusesOddMinutes: Story = {
    args: { data: defaults, history: [] },
    play: async ({ canvas, userEvent, args }) => {
        await userEvent.click(canvas.getByRole('button', { name: /edit|bearbeiten/i }));
        const [askerMinutes] = canvas.getAllByRole('spinbutton', { name: /minutes|minuten/i });
        await userEvent.clear(askerMinutes);
        await userEvent.type(askerMinutes, '45');
        await userEvent.click(canvas.getByRole('button', { name: /save|speichern/i }));
        await expect(await canvas.findByText(/multiple of 30|Vielfaches von 30/i)).toBeVisible();
        await expect(args.onSave).not.toHaveBeenCalled();
    },
};

/** More than six log lines: the rest sits behind one button. */
export const ShowsTheWholeLog: Story = {
    play: async ({ canvas, userEvent }) => {
        await expect(canvas.getAllByRole('row')).toHaveLength(7);
        await userEvent.click(canvas.getByRole('button', { name: /show all 11|alle 11/i }));
        await expect(canvas.getAllByRole('row')).toHaveLength(12);
    },
};

/** As it sits on the page: two columns wide beside a single tile. */
export const InTheRaster: Story = {
    parameters: { tileWidth: 'none' },
    render: (args) => (
        <CardGrid raster>
            <CardGrid.Item span={2}>
                <SessionPolicySettingsCard {...args} />
            </CardGrid.Item>
            <CardGrid.Item>
                <div style={{ height: 400 }} />
            </CardGrid.Item>
        </CardGrid>
    ),
};

/** On a phone the panels stack and the log rows become cards. */
export const Phone: Story = {
    parameters: { tileWidth: 'none' },
    globals: { viewport: { value: 'phone', isRotated: false } },
};
