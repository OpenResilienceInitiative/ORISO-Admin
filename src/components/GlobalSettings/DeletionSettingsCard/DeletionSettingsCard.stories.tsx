import { useEffect, type ReactElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- Storybook subpath export.
import { expect, screen, waitFor, within } from 'storybook/test';
import { delay, http, HttpResponse } from 'msw';
import { getSessionAccessToken, getSessionRefreshToken, setSessionTokens } from '../../../api/auth/tokenSessionStore';
import i18n from '../../../i18n';
import { STAFF_CIRCLES_KEY, type DeletionPreset } from '../../../types/DeletionSettings';
import { CardGrid } from '../../CardGrid';
import type { DeletionCardData } from './deletionSettingsModel';
import { deletionFixture } from './fixtures';
import { CONFIGURATION_LOG_PATH } from './configurationLogPath';
import { DeletionSettingsCardContainer } from '.';

import { toIntlLocale } from '../../../utils/language';
/** The fixture date as the card formats it: the day depends on the host time zone. */
const fixtureDate = new Intl.DateTimeFormat(toIntlLocale('de'), { dateStyle: 'long' }).format(
    new Date(deletionFixture('DSGVO_DEFAULTS').deletion!.settings[0].validSince!),
);

const URL = {
    deletion: '*/service/useradmin/deletion-settings',
    accountInactivity: '*/controls/account-inactivity',
    temporaryAccounts: '*/service/users/admin/temporary-account-settings',
    sessionPolicy: '*/controls/session-policy',
    sessionPolicyHistory: '*/controls/session-policy/history',
};

/** An unsigned fixture token: the card only reads the claims. */
const tokenFor = (claims: object) => `${btoa('{}')}.${btoa(JSON.stringify(claims))}.fixture`;
const PLATFORM_ADMIN = tokenFor({ realm_access: { roles: ['agency-admin', 'tenant-admin'] }, tenantId: 0 });
const TENANT_ADMIN = tokenFor({ realm_access: { roles: ['tenant-admin'] }, tenantId: 4 });
const FIXTURE_REFRESH_TOKEN = 'storybook-refresh-fixture';

let originalTokens: { access: string | null; refresh: string | null } | undefined;
const rememberOriginalTokens = () => {
    originalTokens ??= { access: getSessionAccessToken(), refresh: getSessionRefreshToken() };
};

/** Signs the story in with a fixture token and restores the real session on unmount. */
const WithSession = ({ token, children }: { token: string; children: ReactElement }) => {
    rememberOriginalTokens();
    setSessionTokens(token, FIXTURE_REFRESH_TOKEN);

    useEffect(() => {
        rememberOriginalTokens();
        setSessionTokens(token, FIXTURE_REFRESH_TOKEN);
        i18n.changeLanguage('de').catch(() => undefined);
    }, [token]);

    useEffect(
        () => () => {
            if (originalTokens) {
                setSessionTokens(originalTokens.access, originalTokens.refresh);
                originalTokens = undefined;
            }
        },
        [],
    );

    return children;
};

const serve = (data: DeletionCardData) => [
    http.get(URL.deletion, () => HttpResponse.json(data.deletion)),
    http.get(URL.accountInactivity, () => HttpResponse.json(data.accountInactivity)),
    http.get(URL.temporaryAccounts, () => HttpResponse.json(data.temporaryAccounts)),
    http.get(URL.sessionPolicy, () => HttpResponse.json(data.sessionPolicy)),
    http.get(URL.sessionPolicyHistory, () => HttpResponse.json([])),
];

/** The DSGVO profile with one value changed: the card then reports "Individuell". */
const customised = (): DeletionCardData => {
    const data = deletionFixture('DSGVO_DEFAULTS');
    return {
        ...data,
        deletion: data.deletion && {
            settings: data.deletion.settings.map((setting) =>
                setting.key === 'deletion.chatType.MAIL.readWindow' ? { ...setting, value: 'P3D' } : setting,
            ),
        },
    };
};

const servePreset = (preset: DeletionPreset) => serve(deletionFixture(preset));

const meta = {
    component: DeletionSettingsCardContainer,
    decorators: [
        (Story, context) => (
            <WithSession token={context.parameters.token ?? PLATFORM_ADMIN}>
                <CardGrid>
                    <CardGrid.Item span={3}>
                        <Story />
                    </CardGrid.Item>
                </CardGrid>
            </WithSession>
        ),
    ],
    beforeEach({ msw }) {
        msw.use(...servePreset('DSGVO_DEFAULTS'));
    },
} satisfies Meta<typeof DeletionSettingsCardContainer>;

export default meta;
type Story = StoryObj<typeof meta>;

/** What a platform admin sees on a fresh platform: the DSGVO defaults, every value editable. */
export const Default: Story = {
    play: async ({ canvas }) => {
        await expect(await canvas.findByText('Aktuell: DSGVO-Vorlage')).toBeVisible();
        await expect(canvas.getByRole('button', { name: 'KDG-Vorlage übernehmen' })).toBeEnabled();
        const validity = canvas.getByTestId('validity-deletion.chatType.MAIL.readWindow');
        await expect(validity).toHaveTextContent(
            `Eingestellt seit ${fixtureDate} · Eine Änderung gilt nur für Fristen, die danach beginnen`,
        );
        // A link to the configuration log only once that tab has a route (ORISO-Admin#1368).
        await expect(validity.tagName).toBe(CONFIGURATION_LOG_PATH ? 'A' : 'SPAN');
        await expect(canvas.getAllByText('Noch ohne Wirkung: Der Wert wird nur gespeichert.').length).toBeGreaterThan(
            0,
        );
    },
};

export const Kdg: Story = {
    name: 'KDG-Vorlage',
    beforeEach({ msw }) {
        msw.use(...servePreset('KDG_DEFAULTS'));
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByText('Aktuell: KDG-Vorlage')).toBeVisible();
    },
};

export const Dsgvo: Story = {
    name: 'DSGVO-Vorlage',
    play: async ({ canvas }) => {
        await expect(await canvas.findByText('Aktuell: DSGVO-Vorlage')).toBeVisible();
        // ORISO-Frontend#2974: how long counsellors can read after an advice seeker's account is deleted.
        const account = within(canvas.getByRole('group', { name: 'Kontolöschung · Ratsuchende' }));
        await expect(account.getByLabelText('Lesefrist')).toHaveValue(2);
        await expect(canvas.getByTestId('validity-deletion.adviceSeekerAccount.readWindow')).toHaveTextContent(
            `Eingestellt seit ${fixtureDate} · Eine Änderung gilt nur für spätere Kontolöschungen`,
        );
    },
};

/** One value differs from every profile: the card reports "Individuell". */
export const Individuell: Story = {
    beforeEach({ msw }) {
        msw.use(...serve(customised()));
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByText('Aktuell: Individuell')).toBeVisible();
        await expect(canvas.getByRole('button', { name: 'DSGVO-Vorlage übernehmen' })).toBeEnabled();
    },
};

/** What happens to the circles a deleted counsellor led (ORISO-Frontend#2974). */
export const StaffCircles: Story = {
    name: 'Kontolöschung · Beratende',
    play: async ({ canvas }) => {
        const staff = within(await canvas.findByRole('group', { name: 'Kontolöschung · Beratende' }));
        await expect(staff.getByRole('combobox')).toHaveValue('Übernahme freiwillig');
        await expect(
            staff.getByText(/schlägt ORISO für jeden Kreis und jeden Gruppenchat eine neue Leitung vor/),
        ).toBeVisible();
        await expect(canvas.getByTestId('validity-deletion.staffAccount.circles')).toHaveTextContent(
            `Eingestellt seit ${fixtureDate} · Eine Änderung gilt nur für spätere Kontolöschungen`,
        );
    },
};

/** Half a minute, "immediately" and "off": the last two need no amount (UserService#1115). */
export const SecondsImmediatelyAndOff: Story = {
    name: 'Sekunden, sofort und aus',
    beforeEach({ msw }) {
        const values = new Map([
            ['deletion.chatType.MAIL.readWindow', 'PT30S'],
            ['deletion.chatType.LIVE_CHAT.retention', 'PT0S'],
            ['deletion.caseHandover.retention', 'OFF'],
        ]);
        const data = deletionFixture('DSGVO_DEFAULTS');
        msw.use(
            ...serve({
                ...data,
                deletion: data.deletion && {
                    settings: data.deletion.settings.map((setting) =>
                        setting.key === STAFF_CIRCLES_KEY
                            ? setting
                            : { ...setting, value: values.get(setting.key) ?? setting.value },
                    ),
                },
            }),
        );
    },
    play: async ({ canvas }) => {
        const handovers = within(await canvas.findByRole('group', { name: 'Fallübergaben' }));
        await expect(canvas.getByDisplayValue('Sekunden')).toBeVisible();
        await expect(canvas.getByLabelText(/Löschen nach dem Ende/)).toHaveValue('sofort');
        await expect(handovers.getByLabelText(/Löschen nach/)).toHaveValue('nie (aus)');
    },
};

/** Both live chat periods sit in one panel; a forgotten chat ends after at most 24 hours (ORISO-Admin#1366). */
export const LiveChatPeriods: Story = {
    name: 'Live Chat beenden und löschen',
    play: async ({ canvas, userEvent }) => {
        const liveChat = within(await canvas.findByRole('group', { name: 'Live Chat' }));
        await expect(liveChat.getByLabelText('Löschen nach dem Ende')).toHaveValue(2);
        await userEvent.click(canvas.getByRole('button', { name: 'Bearbeiten' }));
        const end = liveChat.getByLabelText('Beenden nach');
        await userEvent.clear(end);
        await userEvent.type(end, '25');
        await userEvent.click(canvas.getByRole('button', { name: 'Speichern' }));
        await expect(await liveChat.findByText('Erlaubt: 1 Stunde bis 1 Tag.')).toBeVisible();
    },
};

/** "Immediately" deletes for good within a minute, so the card asks before it saves. */
export const ConfirmImmediately: Story = {
    name: 'Rückfrage bei „sofort“',
    play: async ({ canvas, userEvent }) => {
        const liveChat = within(await canvas.findByRole('group', { name: 'Live Chat' }));
        await userEvent.click(canvas.getByRole('button', { name: 'Bearbeiten' }));
        await userEvent.click(liveChat.getAllByRole('combobox')[1]);
        await userEvent.click(await screen.findByRole('option', { name: 'sofort' }));
        await userEvent.click(canvas.getByRole('button', { name: 'Speichern' }));
        const dialog = within(await screen.findByRole('dialog'));
        await waitFor(() => expect(dialog.getByText('Fristen auf „sofort“ setzen?')).toBeVisible());
        await expect(dialog.getByRole('listitem')).toHaveTextContent('Live Chat · Löschfrist nach dem Ende');
    },
};

/** Träger and Beratungsstelle admins read the rules but cannot change them (ADR-049 D4). */
export const ReadOnly: Story = {
    parameters: { token: TENANT_ADMIN },
    beforeEach({ msw }) {
        msw.use(
            http.get(URL.accountInactivity, () => new HttpResponse(null, { status: 403 })),
            http.get(URL.temporaryAccounts, () => new HttpResponse(null, { status: 403 })),
            http.get(URL.sessionPolicy, () => new HttpResponse(null, { status: 403 })),
        );
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByText(/Nur lesen: Diese Regeln legt der Plattform-Admin fest/)).toBeVisible();
        await expect(canvas.queryByRole('button', { name: /übernehmen/ })).toBeNull();
        await expect(canvas.getByRole('button', { name: 'Bearbeiten' })).toHaveAttribute('aria-disabled', 'true');
    },
};

/** The deletion settings are still on their way. */
export const Loading: Story = {
    beforeEach({ msw }) {
        msw.use(
            http.get(URL.deletion, async () => {
                await delay(60_000);
                return HttpResponse.json(deletionFixture('DSGVO_DEFAULTS').deletion);
            }),
        );
    },
    play: async ({ canvas }) => {
        await expect(await canvas.findByRole('heading', { name: 'Löschen' })).toBeVisible();
        await waitFor(() => expect(canvas.queryByTestId('deletion-profile')).toBeNull());
    },
};

/** The deletion settings could not be loaded: no profile and no presets; the other stores stay editable. */
export const ErrorState: Story = {
    name: 'Error',
    beforeEach({ msw }) {
        msw.use(http.get(URL.deletion, () => new HttpResponse(null, { status: 500 })));
    },
    play: async ({ canvas }) => {
        // The tile says it could not load; the pop-up with the reason and "retry" sits in the snackbar host.
        await expect(await canvas.findByText('Dieser Bereich konnte nicht geladen werden.')).toBeVisible();
        await expect(canvas.queryByTestId('deletion-profile')).toBeNull();
        // The presets need the deletion values; the stores that loaded stay editable.
        await expect(canvas.getByRole('button', { name: 'KDG-Vorlage übernehmen' })).toBeDisabled();
        await expect(canvas.getAllByText('Diese Werte konnten nicht geladen werden.')).toHaveLength(2);
        await expect(canvas.getByRole('button', { name: 'Bearbeiten' })).toBeEnabled();
    },
};

/** The card at phone width: the sub-cards stack. */
export const Phone: Story = {
    globals: { viewport: { value: 'phone', isRotated: false } },
    play: async ({ canvas }) => {
        await expect(await canvas.findByText('Aktuell: DSGVO-Vorlage')).toBeVisible();
        await expect(canvas.getByRole('group', { name: 'Mail Beratung' })).toBeVisible();
    },
};
