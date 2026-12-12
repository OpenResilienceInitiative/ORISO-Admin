import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';
import { EMPTY_LOG_FILTERS, type LogFilters } from '../common/logFilters';
import {
    AGENCY_SCOPE,
    PLATFORM_SCOPE,
    TRAEGER,
    TRAEGER_SCOPE,
    TRAEGER_WITHOUT_AGENCIES_SCOPE,
    desktop,
    expectContained,
    inContainer,
    ownAgencyPickerHandlers,
    phone,
    pickerHandlers,
} from '../../../utils/storybook/logStoryFixtures';
import {
    LogFilterBar,
    LOG_FILTER_BAR_BANDS,
    LOG_FILTER_BAR_BANDS_SETTINGS,
    LOG_FILTER_BAR_BANDS_WITHOUT_AGENCY,
    type LogFilterBarProps,
} from '.';

const TYPES = [
    { value: 'GRANTED', label: 'Gewährt' },
    { value: 'DENIED', label: 'Abgelehnt' },
    { value: 'WITHDRAWN', label: 'Zurückgezogen' },
];

/** Holds the filters like `useLogFilters` does with the URL. */
const Stateful = ({ initial = EMPTY_LOG_FILTERS, ...props }: LogFilterBarProps & { initial?: LogFilters }) => {
    const [filters, setFilters] = useState(initial);
    return (
        <LogFilterBar
            {...props}
            filters={filters}
            onChange={(next) => {
                props.onChange(next);
                setFilters((current) => ({ ...current, ...next }));
            }}
            onReset={() => {
                props.onReset();
                setFilters(EMPTY_LOG_FILTERS);
            }}
        />
    );
};

const FILTERED: LogFilters = { ...EMPTY_LOG_FILTERS, from: '2026-12-01', to: '2026-12-11', types: ['GRANTED'] };

/**
 * The one filter bar of every log tab (ORISO-Admin#1368): Von, Bis, Träger, Beratungsstelle, Typ and
 * Zurücksetzen in one row; folded behind "Filter" where the row does not fit.
 */
const meta = {
    component: LogFilterBar,
    render: (args) => <Stateful {...args} />,
    parameters: { layout: 'padded' },
    globals: desktop,
    args: {
        filters: EMPTY_LOG_FILTERS,
        onChange: fn(),
        onReset: fn(),
        typeOptions: TYPES,
        scope: PLATFORM_SCOPE,
    },
    beforeEach({ msw }) {
        msw.use(...pickerHandlers);
    },
} satisfies Meta<typeof LogFilterBar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Platform admin, nothing set: every field in one row, "Zurücksetzen" disabled. */
export const PlatformNothingSet: Story = {
    decorators: [inContainer(1200)],
    play: async ({ canvas, args, userEvent }) => {
        const group = canvas.getByRole('group', { name: 'Protokoll filtern' });
        await waitFor(() => expect(group).toBeVisible());
        await expect(canvas.getByRole('button', { name: 'Zurücksetzen' })).toBeDisabled();
        await userEvent.type(canvas.getByLabelText('Von'), '2026-12-01');
        await expect(args.onChange).toHaveBeenCalledWith({ from: '2026-12-01' });
        await expect(canvas.getByRole('button', { name: 'Zurücksetzen' })).toBeEnabled();
    },
};

/** Filters set (e.g. from a link): "Zurücksetzen" clears them all at once. */
export const PlatformWithFilters: Story = {
    decorators: [inContainer(1200)],
    render: (args) => <Stateful {...args} initial={FILTERED} />,
    play: async ({ canvas, args, userEvent }) => {
        await expect(canvas.getByLabelText('Von')).toHaveValue('2026-12-01');
        await userEvent.click(canvas.getByRole('button', { name: 'Zurücksetzen' }));
        await expect(args.onReset).toHaveBeenCalledTimes(1);
        await expect(canvas.getByLabelText('Von')).toHaveValue('');
    },
};

/** Träger admin: the Träger is shown as the user lists' chip, locked, the lock says why (decision 2A). */
export const TraegerAdminLocked: Story = {
    decorators: [inContainer(1200)],
    args: { scope: TRAEGER_SCOPE },
    play: async ({ canvas }) => {
        const locked = canvas.getByTestId('log-filter-tenant-locked');
        await expect(locked).toHaveTextContent(TRAEGER);
        // The name only, never the internal Träger ID.
        await expect(locked).not.toHaveTextContent(/\d/);
        await expect(canvas.queryByRole('combobox', { name: 'Träger' })).toBeNull();
        canvas.getByTestId('log-filter-tenant-lock').focus();
        await waitFor(() => expect(canvas.getByRole('tooltip')).toHaveTextContent('Durch Ihre Rolle festgelegt'));
    },
};

/** Träger admin without `Agency.read`: no Beratungsstelle picker, so its list is never asked for (403). */
export const TraegerAdminWithoutAgencyList: Story = {
    decorators: [inContainer(1200)],
    args: { scope: TRAEGER_WITHOUT_AGENCIES_SCOPE },
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('log-filter-tenant-locked')).toBeVisible();
        await expect(canvas.queryByRole('combobox', { name: 'Beratungsstelle' })).toBeNull();
    },
};

/** A Träger and a Beratungsstelle from a link: both named from the lists, not shown as bare IDs. */
export const PlatformDeepLinkNames: Story = {
    decorators: [inContainer(1200)],
    render: (args) => <Stateful {...args} initial={{ ...EMPTY_LOG_FILTERS, tenantId: 3, agencyId: 12 }} />,
    play: async ({ canvas }) => {
        await waitFor(() => expect(canvas.getByRole('combobox', { name: 'Träger' })).toHaveValue(TRAEGER));
        await waitFor(() =>
            expect(canvas.getByRole('combobox', { name: 'Beratungsstelle' })).toHaveValue('Suchtberatung Springfield'),
        );
    },
};

/** The values Chrome (de-DE) reports while the year of 15.12.2026 is typed digit by digit. */
const TYPED_YEAR = ['0002-12-15', '0020-12-15', '0202-12-15', '2026-12-15'];

/** Sets the value the way the browser does on each keystroke, so React sees one input event per value. */
const typeAsChrome = (input: HTMLInputElement, value: string) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
};

/**
 * Typing a date by keyboard: the partial years Chrome reports stay in the field and never reach the URL;
 * the bar commits once, with the complete day.
 */
export const TypingADate: Story = {
    decorators: [inContainer(1200)],
    play: async ({ canvas, args }) => {
        const from = canvas.getByLabelText('Von');
        if (!(from instanceof HTMLInputElement)) throw new Error('Von is no input');
        TYPED_YEAR.slice(0, 3).forEach((value) => typeAsChrome(from, value));
        await expect(args.onChange).not.toHaveBeenCalled();
        await expect(from).toHaveValue('0202-12-15');
        typeAsChrome(from, TYPED_YEAR[3]);
        await waitFor(() => expect(args.onChange).toHaveBeenCalledWith({ from: '2026-12-15' }));
        await expect(args.onChange).toHaveBeenCalledTimes(1);
    },
};

/** Beratungsstellen-Admin: Träger locked as well, the Beratungsstelle picker offers only their own. */
export const StellenAdmin: Story = {
    decorators: [inContainer(1200)],
    args: { scope: AGENCY_SCOPE },
    beforeEach({ msw }) {
        msw.use(...ownAgencyPickerHandlers);
    },
    play: async ({ canvas }) => {
        await expect(canvas.getByTestId('log-filter-tenant-locked')).toHaveTextContent(TRAEGER);
        await waitFor(() =>
            expect(canvas.getByRole('combobox', { name: 'Beratungsstelle' })).toHaveAttribute(
                'placeholder',
                'Meine Beratungsstellen',
            ),
        );
    },
};

/** The inactivity log has no Beratungsstelle: five controls. */
export const WithoutAgencyFilter: Story = {
    decorators: [inContainer(1200)],
    args: { agencyFilter: false },
    play: async ({ canvas }) => {
        await expect(canvas.queryByRole('combobox', { name: 'Beratungsstelle' })).toBeNull();
        await expect(canvas.getByRole('combobox', { name: 'Typ' })).toBeInTheDocument();
    },
};

/** Exactly at the threshold the six controls fit in one row, in German. */
export const AtRowThreshold: Story = {
    decorators: [inContainer(LOG_FILTER_BAR_BANDS.wideFrom)],
    render: (args) => <Stateful {...args} initial={FILTERED} />,
    play: async ({ canvasElement, canvas }) => {
        await waitFor(() => expect(canvasElement.querySelector('[data-layout="row"]')).not.toBeNull());
        await waitFor(() => expect(canvas.getByRole('button', { name: 'Zurücksetzen' })).toBeVisible());
        await expectContained(canvasElement, 'fieldset > *');
    },
};

/** One pixel below it the row folds behind "Filter", which counts the active filters. */
export const JustBelowRowThreshold: Story = {
    decorators: [inContainer(LOG_FILTER_BAR_BANDS.wideFrom - 1)],
    render: (args) => <Stateful {...args} initial={FILTERED} />,
    play: async ({ canvasElement, canvas }) => {
        await waitFor(() => expect(canvasElement.querySelector('[data-layout="folded"]')).not.toBeNull());
        await expect(canvas.getByRole('button', { name: /^Filter/ })).toHaveTextContent('3');
        await expectContained(canvasElement, '[role="group"] > *');
    },
};

/** The inactivity log's five controls at their own threshold, still in one row. */
export const WithoutAgencyAtRowThreshold: Story = {
    decorators: [inContainer(LOG_FILTER_BAR_BANDS_WITHOUT_AGENCY.wideFrom)],
    args: { agencyFilter: false },
    render: (args) => <Stateful {...args} initial={FILTERED} />,
    play: async ({ canvasElement }) => {
        await waitFor(() => expect(canvasElement.querySelector('[data-layout="row"]')).not.toBeNull());
        await expectContained(canvasElement, 'fieldset > *');
    },
};

/** Phone 390: folded; opening "Filter" shows the fields one under the other. */
export const Phone: Story = {
    globals: phone,
    decorators: [inContainer(390)],
    play: async ({ canvasElement, canvas, userEvent }) => {
        const toggle = canvas.getByRole('button', { name: /^Filter/ });
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(toggle);
        await waitFor(() => expect(canvas.getByLabelText('Von')).toBeVisible());
        await expect(canvas.getByRole('combobox', { name: 'Typ' })).toBeInTheDocument();
        await expectContained(canvasElement, '[role="group"] > * > *');
    },
};

const SETTINGS = [
    { value: 'deletion.chatType.MAIL.readWindow', label: 'Mail Beratung: Lesefrist nach Löschung' },
    {
        value: 'deletion.chatType.INTERNAL_GROUP_CHAT.retention',
        label: 'Interne Gruppenchats: Archivierte Besprechung löschen nach',
    },
    { value: 'deletion.deletedAdviceSeekerNotice', label: 'Hinweis „Gelöschte:r Ratsuchende:r“ entfernen nach' },
];

const SETTING_LINKED: LogFilters = {
    ...EMPTY_LOG_FILTERS,
    from: '2026-12-01',
    to: '2026-12-11',
    settingKey: 'deletion.chatType.INTERNAL_GROUP_CHAT.retention',
};

/**
 * The Konfiguration tab (ORISO-Admin#1368): global settings belong to no Träger or Beratungsstelle, so the bar
 * offers Von, Bis and Einstellung. Opened from the Löschen card, the setting is already chosen, by name.
 */
export const SettingsDeepLinked: Story = {
    decorators: [inContainer(LOG_FILTER_BAR_BANDS_SETTINGS.wideFrom)],
    args: { typeOptions: [], settingOptions: SETTINGS, tenantFilter: false, agencyFilter: false, scope: AGENCY_SCOPE },
    render: (args) => <Stateful {...args} initial={SETTING_LINKED} />,
    play: async ({ canvasElement, canvas, args, userEvent }) => {
        await waitFor(() => expect(canvasElement.querySelector('[data-layout="row"]')).not.toBeNull());
        await expect(canvas.getByTitle('Interne Gruppenchats: Archivierte Besprechung löschen nach')).toBeVisible();
        await expect(canvas.queryByText('Träger')).toBeNull();
        await expect(canvas.queryByRole('combobox', { name: 'Typ' })).toBeNull();
        await expectContained(canvasElement, 'fieldset > *');
        await userEvent.click(canvas.getByRole('button', { name: 'Zurücksetzen' }));
        await expect(args.onReset).toHaveBeenCalled();
    },
};

/** One pixel below the settings bar's threshold it folds behind "Filter", which counts the three filters. */
export const SettingsJustBelowRowThreshold: Story = {
    decorators: [inContainer(LOG_FILTER_BAR_BANDS_SETTINGS.wideFrom - 1)],
    args: { typeOptions: [], settingOptions: SETTINGS, tenantFilter: false, agencyFilter: false, scope: AGENCY_SCOPE },
    render: (args) => <Stateful {...args} initial={SETTING_LINKED} />,
    play: async ({ canvasElement, canvas }) => {
        await waitFor(() => expect(canvasElement.querySelector('[data-layout="folded"]')).not.toBeNull());
        await expect(canvas.getByRole('button', { name: /^Filter/ })).toHaveTextContent('3');
        await expectContained(canvasElement, '[role="group"] > *');
    },
};
