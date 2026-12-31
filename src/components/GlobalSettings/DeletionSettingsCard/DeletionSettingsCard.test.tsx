import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { SnackbarHost } from '../../Snackbar';
import i18n from '../../../i18n';
import { clearSessionTokens, setSessionTokens } from '../../../api/auth/tokenSessionStore';
import type { DeletionPreset } from '../../../types/DeletionSettings';
import type { SessionPolicyChange } from '../../../types/SessionPolicySettings';
import type { DeletionCardData, DeletionSavePlan } from './deletionSettingsModel';
import { CONFIGURATION_LOG_PATH } from './configurationLogPath';
import { deletionFixture } from './fixtures';
import { DeletionSettingsCard, DeletionSettingsCardContainer, configurationLogHref, rebaseDraft } from '.';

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

const HISTORY: SessionPolicyChange[] = [
    {
        userType: 'consultant',
        setting: 'inactivityMinutes',
        oldValue: '30',
        newValue: '45',
        changedByName: 'platform.admin',
        effectiveFrom: '2026-12-10T09:00:00Z',
    },
];

const serve = (data: DeletionCardData) => [
    http.get(URL.deletion, () => HttpResponse.json(data.deletion)),
    http.get(URL.accountInactivity, () => HttpResponse.json(data.accountInactivity)),
    http.get(URL.temporaryAccounts, () => HttpResponse.json(data.temporaryAccounts)),
    http.get(URL.sessionPolicy, () => HttpResponse.json(data.sessionPolicy)),
    http.get(URL.sessionPolicyHistory, () => HttpResponse.json(HISTORY)),
];

const server = setupServer(...serve(deletionFixture('DSGVO_DEFAULTS')));
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());
afterEach(() => {
    server.resetHandlers();
    clearSessionTokens();
});

const signIn = (platformAdmin: boolean) =>
    setSessionTokens(
        `header.${btoa(
            JSON.stringify(
                platformAdmin
                    ? { realm_access: { roles: ['agency-admin', 'tenant-admin'] }, tenantId: 0 }
                    : { realm_access: { roles: ['tenant-admin'] }, tenantId: 4 },
            ),
        )}.signature`,
        null,
    );

beforeEach(async () => {
    render(<SnackbarHost />);
    signIn(true);
    await i18n.changeLanguage('de');
});

const showCard = () =>
    render(
        <MemoryRouter>
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <DeletionSettingsCardContainer />
            </QueryClientProvider>
        </MemoryRouter>,
    );

const panel = (name: string) => within(screen.getByRole('group', { name }));
const profile = async () => (await screen.findByTestId('deletion-profile')).textContent;

describe('preset detection', () => {
    it.each<[DeletionPreset, string]>([
        ['DSGVO_DEFAULTS', 'Aktuell: DSGVO-Vorlage'],
        ['KDG_DEFAULTS', 'Aktuell: KDG-Vorlage'],
    ])('names %s when every value follows it', async (preset, text) => {
        server.use(...serve(deletionFixture(preset)));
        showCard();
        await waitFor(async () => expect(await profile()).toBe(text));
    });

    it('says "Individuell" as soon as one value differs', async () => {
        const data = deletionFixture('KDG_DEFAULTS');
        data.accountInactivity = { ...data.accountInactivity!, otherMonths: 7 };
        server.use(...serve(data));
        showCard();
        await waitFor(async () => expect(await profile()).toBe('Aktuell: Individuell'));
    });

    it.each<DeletionPreset>(['KDG_DEFAULTS', 'DSGVO_DEFAULTS'])(
        'claims no %s for an admin who may not read every value',
        async (preset) => {
            signIn(false);
            const forbidden = () => new HttpResponse(null, { status: 403 });
            server.use(
                http.get(URL.accountInactivity, forbidden),
                http.get(URL.temporaryAccounts, forbidden),
                http.get(URL.sessionPolicy, forbidden),
                ...serve(deletionFixture(preset)),
            );
            showCard();
            await screen.findByTestId('validity-deletion.chatType.MAIL.readWindow');
            await waitFor(() => expect(screen.queryByTestId('deletion-profile')).not.toBeInTheDocument());
        },
    );

    it('still says "Individuell" to such an admin when a visible value differs from both profiles', async () => {
        signIn(false);
        const data = deletionFixture('KDG_DEFAULTS');
        data.deletion!.settings[0] = { ...data.deletion!.settings[0], value: 'P3D' };
        const forbidden = () => new HttpResponse(null, { status: 403 });
        server.use(
            http.get(URL.accountInactivity, forbidden),
            http.get(URL.temporaryAccounts, forbidden),
            http.get(URL.sessionPolicy, forbidden),
            ...serve(data),
        );
        showCard();
        await waitFor(async () => expect(await profile()).toBe('Aktuell: Individuell'));
    });

    it('speaks English', async () => {
        await i18n.changeLanguage('en');
        server.use(...serve(deletionFixture('DSGVO_DEFAULTS')));
        showCard();
        await waitFor(async () => expect(await profile()).toBe('Current: GDPR template'));
        expect(screen.getByRole('button', { name: 'Apply KDG template' })).toBeEnabled();
    });
});

describe('each value', () => {
    it('shows since when it is set and, if anything uses it yet, what a change affects (D2)', async () => {
        showCard();
        const mail = await screen.findByTestId('validity-deletion.chatType.MAIL.readWindow');
        expect(mail).toHaveTextContent(
            `Eingestellt seit ${fixtureDate} · Eine Änderung gilt nur für Fristen, die danach beginnen`,
        );
        expect(screen.getByTestId('validity-deletion.chatType.INTERNAL_GROUP_CHAT.retention')).toHaveTextContent(
            new RegExp(`^Eingestellt seit ${fixtureDate}$`),
        );
        expect(screen.getByTestId('validity-deletion.caseHandover.retention')).toHaveTextContent(
            'Eine Änderung gilt sofort, auch für Vorhandenes',
        );
    });

    // UserService fixes an account's period when it creates the account, for staff too.
    it('says that account periods reach newly created accounts only, and names no log', async () => {
        showCard();
        await screen.findByTestId('deletion-profile');
        ['askerMonths', 'consultantMonths', 'otherMonths'].forEach((field) =>
            expect(screen.getByTestId(`validity-accountInactivity.${field}`)).toHaveTextContent(
                /^Eine Änderung gilt nur für neue Konten$/,
            ),
        );
        expect(screen.getByTestId('validity-temporaryAccounts.chatInactivityDays')).toHaveTextContent(
            /^Eine Änderung gilt nur für neue Konten$/,
        );
    });

    it('says what happens to inactive accounts: advice seekers deleted, other roles locked', async () => {
        showCard();
        await screen.findByTestId('deletion-profile');
        const accounts = screen.getByRole('region', { name: 'Konten' });
        expect(accounts).toHaveTextContent('nur, wenn der technische Betrieb die Prüfung eingeschaltet hat');
        expect(accounts).toHaveTextContent('Im Prüfmodus zählt ORISO die Fälle nur');
        expect(accounts).toHaveTextContent('Eine Änderung gilt nur für neue Konten');
        expect(accounts).toHaveTextContent('keine Warnung');
        expect(accounts).not.toHaveTextContent(/Erinnerung|vorher informiert/);
        expect(
            panel('Inaktive Konten · Ratsuchende').getByText(/wird ihr Konto mit allen Chats gelöscht/),
        ).toBeVisible();
        expect(panel('Inaktive Konten · Beratende').getByText(/gesperrt, nicht gelöscht/)).toBeVisible();
        expect(panel('Inaktive Konten · Admins und andere').getByText(/gesperrt, nicht gelöscht/)).toBeVisible();
    });

    it.each([
        ['de', /gelten nur für neue Konten/],
        ['en', /apply to new accounts only/],
    ])('excepts account periods where it says changes reach staff at once (%s)', async (language, exception) => {
        await i18n.changeLanguage(language);
        expect(i18n.t('globalSettings.deletion.preset.confirm.content', { profile: 'X' })).toMatch(exception);
        expect(i18n.t('globalSettings.deletion.help.slide.scope.body')).toMatch(exception);
    });

    it('builds the configuration log address with the value as filter', () => {
        expect(configurationLogHref('deletion.chatType.MAIL.readWindow', '/admin/logs/configuration')).toBe(
            '/admin/logs/configuration?settingKey=deletion.chatType.MAIL.readWindow',
        );
        expect(configurationLogHref('deletion.chatType.MAIL.readWindow', '')).toBeUndefined();
    });

    it('links no value the configuration log does not hold', () => {
        ['sessionPolicy.asker', 'accountInactivity.askerMonths', 'temporaryAccounts.chatInactivityDays'].forEach(
            (key) => expect(configurationLogHref(key, '/admin/logs/configuration')).toBeUndefined(),
        );
    });

    // The tab comes with the Logs pages (ORISO-Admin#1368); a link before that would open "page not found".
    it.runIf(!CONFIGURATION_LOG_PATH)('shows the date as plain text while that tab has no route', async () => {
        showCard();
        const mail = await screen.findByTestId('validity-deletion.chatType.MAIL.readWindow');
        expect(mail.tagName).toBe('SPAN');
        expect(screen.queryByRole('link', { name: /Eingestellt seit/ })).toBeNull();
    });

    it.runIf(CONFIGURATION_LOG_PATH)('links each value to its history once that tab exists', async () => {
        showCard();
        const mail = await screen.findByTestId('validity-deletion.chatType.MAIL.readWindow');
        expect(mail).toHaveAttribute('href', `${CONFIGURATION_LOG_PATH}?settingKey=deletion.chatType.MAIL.readWindow`);
    });

    it('claims no effect for the sign-in rules, which nothing applies yet', async () => {
        showCard();
        await screen.findByTestId('deletion-profile');
        const area = screen.getByRole('region', { name: 'Anmeldung' });
        expect(area).toHaveTextContent('Diese Regeln sind noch ohne Wirkung');
        expect(area).not.toHaveTextContent(/sofort|Eine Änderung gilt|Eingestellt seit/);
        expect(panel('Beratende').getByText('Noch ohne Wirkung: Der Wert wird nur gespeichert.')).toBeVisible();
    });

    it('keeps the change log of the sign-in rules, newest values with who set them', async () => {
        showCard();
        const log = await screen.findByRole('table', { name: 'Änderungsprotokoll' });
        expect(await within(log).findByText('platform.admin')).toBeVisible();
        expect(within(log).getByText('Beratende: Abmeldung nach Inaktivität (Minuten)')).toBeVisible();
    });

    it('says so when the change log cannot be loaded', async () => {
        server.use(http.get(URL.sessionPolicyHistory, () => new HttpResponse(null, { status: 500 })));
        showCard();
        expect(await screen.findByText('Das Änderungsprotokoll konnte nicht geladen werden.')).toBeInTheDocument();
    });

    it('names the default while no one changed it', async () => {
        showCard();
        expect(await screen.findByTestId('validity-deletion.chatType.MAIL.retention')).toHaveTextContent(
            /^Standardwert$/,
        );
    });

    it('says which values no deletion job uses yet', async () => {
        showCard();
        await screen.findByTestId('deletion-profile');
        expect(panel('Mail Beratung').getAllByText('Noch ohne Wirkung: Der Wert wird nur gespeichert.')).toHaveLength(
            1,
        );
        expect(panel('Live Chat').queryByText('Noch ohne Wirkung: Der Wert wird nur gespeichert.')).toBeNull();
        // Four deletion values and the three sign-in groups.
        expect(screen.getAllByText('Noch ohne Wirkung: Der Wert wird nur gespeichert.')).toHaveLength(7);
    });

    it.each([
        ['de', 'seconds', '1 Sekunde', '2 Sekunden'],
        ['de', 'minutes', '1 Minute', '2 Minuten'],
        ['de', 'hours', '1 Stunde', '2 Stunden'],
        ['de', 'days', '1 Tag', '2 Tage'],
        ['en', 'seconds', '1 second', '2 seconds'],
        ['en', 'minutes', '1 minute', '2 minutes'],
        ['en', 'hours', '1 hour', '2 hours'],
        ['en', 'days', '1 day', '2 days'],
    ])('names %s %s in the singular and the plural', async (language, unit, one, two) => {
        await i18n.changeLanguage(language);
        expect(i18n.t(`globalSettings.deletion.duration.${unit}`, { count: 1 })).toBe(one);
        expect(i18n.t(`globalSettings.deletion.duration.${unit}`, { count: 2 })).toBe(two);
    });

    it('puts at most two panels in a row, so their texts have room', async () => {
        showCard();
        await screen.findByTestId('deletion-profile');
        ['Konten', 'Chats nach Art', 'Archiv', 'Anmeldung'].forEach((name) => {
            const grid = screen.getByRole('region', { name }).querySelector('[style*="--tile-sections-columns"]');
            expect(grid).toHaveStyle({ '--tile-sections-columns': '2' });
        });
    });

    it('shows a duration in its largest whole unit', async () => {
        showCard();
        await screen.findByTestId('deletion-profile');
        expect(panel('Live Chat').getByLabelText('Löschen nach dem Ende')).toHaveValue(2);
        expect(panel('Mail Beratung').getByLabelText('Archivierte löschen nach')).toHaveValue(365);
    });

    it('shows the admins row only when the sign-in settings carry it', async () => {
        const data = deletionFixture('DSGVO_DEFAULTS');
        delete data.sessionPolicy!.admin;
        server.use(...serve(data));
        showCard();
        await screen.findByRole('group', { name: 'Beratende' });
        expect(screen.queryByRole('group', { name: 'Admins' })).toBeNull();
    });

    it('shows the archive rules that cannot be set as text', async () => {
        showCard();
        expect(await screen.findByText('Wer einen Chat zurückholen darf')).toBeVisible();
        expect(screen.queryByRole('group', { name: 'Wer einen Chat zurückholen darf' })).toBeNull();
    });
});

describe('read only (ADR-049 D4)', () => {
    let writes: string[] = [];
    const recordWrite = ({ request }: { request: Request }) => {
        if (request.method !== 'GET') writes.push(`${request.method} ${request.url}`);
    };
    beforeEach(() => {
        writes = [];
        server.events.on('request:start', recordWrite);
    });
    afterEach(() => server.events.removeListener('request:start', recordWrite));

    /** Pressing "Bearbeiten" opens no editor and writes to none of the stores. */
    const expectEditingRefused = async () => {
        const edit = screen.getByRole('button', { name: 'Bearbeiten' });
        expect(edit).toHaveAttribute('aria-disabled', 'true');
        await userEvent.click(edit);
        expect(screen.queryByRole('button', { name: 'Speichern' })).toBeNull();
        expect(panel('Mail Beratung').getByLabelText('Lesefrist')).toBeDisabled();
        expect(writes).toEqual([]);
    };

    it.each([
        ['global-support-admin', { realm_access: { roles: ['global-support-admin', 'user-admin'] }, tenantId: 0 }],
        ['restricted-consultant-admin', { realm_access: { roles: ['restricted-consultant-admin'] }, tenantId: 4 }],
    ])('shows the rules read-only to a %s, who may read but not save them', async (_role, claims) => {
        setSessionTokens(`header.${btoa(JSON.stringify(claims))}.signature`, null);
        showCard();
        expect(await screen.findByText(/Nur lesen: Diese Regeln legt der Plattform-Admin fest/)).toBeVisible();
        expect(screen.getByTestId('deletion-profile')).toHaveTextContent('Aktuell: DSGVO-Vorlage');
        expect(screen.queryByRole('button', { name: /übernehmen/ })).toBeNull();
        await expectEditingRefused();
    });

    it('lets Träger and Beratungsstelle admins read but not change the rules', async () => {
        signIn(false);
        server.use(
            http.get(URL.accountInactivity, () => new HttpResponse(null, { status: 403 })),
            http.get(URL.temporaryAccounts, () => new HttpResponse(null, { status: 403 })),
            http.get(URL.sessionPolicy, () => new HttpResponse(null, { status: 403 })),
        );
        showCard();
        expect(await screen.findByText(/Nur lesen: Diese Regeln legt der Plattform-Admin fest/)).toBeVisible();
        expect(screen.queryByRole('button', { name: /übernehmen/ })).toBeNull();
        expect(panel('Mail Beratung').getByLabelText('Lesefrist')).toBeDisabled();
        expect(screen.getAllByText('Diese Werte sieht nur der Plattform-Admin.').length).toBeGreaterThan(0);
        await expectEditingRefused();
    });
});

describe('saving', () => {
    it('sends a changed duration as ISO-8601 without a preset, and nothing to the other stores', async () => {
        let body: unknown;
        const others: string[] = [];
        server.use(
            http.put(URL.deletion, async ({ request }) => {
                body = await request.json();
                const saved = deletionFixture('DSGVO_DEFAULTS').deletion!;
                return HttpResponse.json({
                    settings: saved.settings.map((setting) =>
                        setting.key === 'deletion.chatType.MAIL.readWindow' ? { ...setting, value: 'P7D' } : setting,
                    ),
                });
            }),
            http.put(URL.accountInactivity, () => {
                others.push('accountInactivity');
                return HttpResponse.json({});
            }),
        );
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const field = panel('Mail Beratung').getByLabelText('Lesefrist');
        await userEvent.clear(field);
        await userEvent.type(field, '7');
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() =>
            expect(body).toEqual({
                changes: [{ key: 'deletion.chatType.MAIL.readWindow', value: 'P7D', expectedValue: 'P14D' }],
                preset: null,
            }),
        );
        expect(others).toEqual([]);
        expect(await screen.findByText('Löschregeln gespeichert.')).toBeVisible();
        // The closed card shows what the server confirmed.
        await waitFor(() => expect(panel('Mail Beratung').getByLabelText('Lesefrist')).toBeDisabled());
        expect(panel('Mail Beratung').getByLabelText('Lesefrist')).toHaveValue(7);
        expect(await profile()).toBe('Aktuell: Individuell');
    });

    it('does not overwrite deletion values another admin saved while the draft was open', async () => {
        // The UserService checks no revision on this PUT; the card reads again right before it.
        let sent = false;
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const field = panel('Mail Beratung').getByLabelText('Lesefrist');
        await userEvent.clear(field);
        await userEvent.type(field, '7');
        const saved = deletionFixture('DSGVO_DEFAULTS').deletion!;
        server.use(
            http.get(URL.deletion, () =>
                HttpResponse.json({
                    settings: saved.settings.map((setting) =>
                        setting.key === 'deletion.chatType.LIVE_CHAT.retention'
                            ? { ...setting, value: 'P1D' }
                            : setting,
                    ),
                }),
            ),
            http.put(URL.deletion, () => {
                sent = true;
                return HttpResponse.json(saved);
            }),
        );
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        expect(
            await screen.findByText(
                'Jemand hat die Löschregeln gerade geändert. Bitte laden Sie neu und versuchen Sie es erneut.',
            ),
        ).toBeVisible();
        expect(sent).toBe(false);
    });

    it('keeps the stored "stay signed in" maximum when the option is turned off', async () => {
        let body: unknown;
        server.use(
            http.put(URL.sessionPolicy, async ({ request }) => {
                body = await request.json();
                return HttpResponse.json(deletionFixture('DSGVO_DEFAULTS').sessionPolicy);
            }),
        );
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const consultant = panel('Beratende');
        const maxDays = consultant.getByLabelText('Höchstens (Tage)');
        await userEvent.clear(maxDays);
        await userEvent.type(maxDays, '10');
        await userEvent.click(consultant.getByRole('switch', { name: '„Angemeldet bleiben“ anbieten' }));
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() =>
            expect(body).toMatchObject({
                consultant: { inactivityMinutes: 30, staySignedInEnabled: false, staySignedInMaxDays: 30 },
            }),
        );
    });

    it('rejects a read window beyond 30 days before sending it', async () => {
        let sent = false;
        server.use(
            http.put(URL.deletion, () => {
                sent = true;
                return HttpResponse.json({});
            }),
        );
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const field = panel('Mail Beratung').getByLabelText('Lesefrist');
        await userEvent.clear(field);
        await userEvent.type(field, '31');
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        expect(await screen.findByText('Erlaubt: sofort bis 30 Tage.')).toBeVisible();
        expect(sent).toBe(false);
    });

    describe('live chat periods (ORISO-Admin#1366)', () => {
        const END = 'Beenden nach';
        const DELETE = 'Löschen nach dem Ende';
        const END_KEY = 'deletion.chatType.LIVE_CHAT.endAfter';
        const DELETE_KEY = 'deletion.chatType.LIVE_CHAT.retention';
        const captureSave = () => {
            const bodies: unknown[] = [];
            server.use(
                http.put(URL.deletion, async ({ request }) => {
                    const body = (await request.json()) as { changes: { key: string; value: string }[] };
                    bodies.push(body);
                    // As the UserService does: the answer holds the saved values.
                    return HttpResponse.json({
                        settings: deletionFixture('DSGVO_DEFAULTS').deletion!.settings.map((setting) => ({
                            ...setting,
                            value: body.changes.find((change) => change.key === setting.key)?.value ?? setting.value,
                        })),
                    });
                }),
            );
            return bodies;
        };
        const saveAs = async (label: string, amount: string) => {
            showCard();
            await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
            const field = panel('Live Chat').getByLabelText(label);
            await userEvent.clear(field);
            await userEvent.type(field, amount);
            await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        };

        it('shows when a forgotten chat ends, then when an ended one is deleted', async () => {
            showCard();
            await screen.findByTestId('deletion-profile');
            const amounts = panel('Live Chat').getAllByRole('spinbutton');
            expect(amounts).toEqual([
                panel('Live Chat').getByLabelText(END),
                panel('Live Chat').getByLabelText(DELETE),
            ]);
            expect(amounts[0]).toHaveValue(6);
            expect(amounts[1]).toHaveValue(2);
        });

        it.each([
            [END, '1', { key: END_KEY, value: 'PT1H', expectedValue: 'PT6H' }, 'Stunden'],
            [END, '24', { key: END_KEY, value: 'P1D', expectedValue: 'PT6H' }, 'Tage'],
            [DELETE, '1', { key: DELETE_KEY, value: 'P1D', expectedValue: 'P2D' }, 'Tage'],
        ])('saves "%s" = %s and shows the confirmed value', async (label, amount, change, confirmedUnit) => {
            const bodies = captureSave();
            await saveAs(label, amount);
            await waitFor(() => expect(bodies).toEqual([{ changes: [change], preset: null }]));
            // The fields are locked while saving too, so wait for the answer first.
            expect(await screen.findByText('Löschregeln gespeichert.')).toBeVisible();
            // The closed card shows what the server confirmed, in the largest whole unit: 24 hours are 1 day.
            await waitFor(() => expect(panel('Live Chat').getByLabelText(label)).toBeDisabled());
            expect(panel('Live Chat').getByLabelText(label)).toHaveValue(1);
            const units = panel('Live Chat').getAllByRole('combobox');
            expect(units[label === END ? 0 : 1]).toHaveValue(confirmedUnit);
        });

        it.each([
            [END, '25', 'Erlaubt: 1 Stunde bis 1 Tag.'],
            [DELETE, '3', 'Erlaubt: sofort bis 2 Tage.'],
        ])('rejects "%s" = %s before sending it', async (label, amount, message) => {
            const bodies = captureSave();
            await saveAs(label, amount);
            expect(await screen.findByText(message)).toBeVisible();
            expect(bodies).toEqual([]);
        });

        describe('set to "immediately"', () => {
            const TITLE = 'Fristen auf „sofort“ setzen?';
            const chooseImmediately = async () => {
                showCard();
                await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
                await userEvent.click(panel('Live Chat').getAllByRole('combobox')[1]);
                await userEvent.click(await screen.findByRole('option', { name: 'sofort' }));
                await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
                return within(await screen.findByRole('dialog'));
            };

            it('asks first, names the period, and saves it once confirmed', async () => {
                const bodies = captureSave();
                const dialog = await chooseImmediately();
                expect(dialog.getByText(TITLE)).toBeVisible();
                expect(dialog.getByRole('listitem')).toHaveTextContent(/^Live Chat · Löschen nach dem Ende$/);
                expect(bodies).toEqual([]);

                await userEvent.click(dialog.getByRole('button', { name: 'Auf „sofort“ setzen' }));
                await waitFor(() =>
                    expect(bodies).toEqual([
                        { changes: [{ key: DELETE_KEY, value: 'PT0S', expectedValue: 'P2D' }], preset: null },
                    ]),
                );
                expect(await screen.findByText('Löschregeln gespeichert.')).toBeVisible();
                expect(screen.queryByText(TITLE)).toBeNull();
            });

            it('sends nothing when cancelled, keeps the draft, and asks again on the next save', async () => {
                const bodies = captureSave();
                const dialog = await chooseImmediately();
                await userEvent.click(dialog.getByRole('button', { name: 'Abbrechen' }));
                await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
                expect(bodies).toEqual([]);
                expect(panel('Live Chat').getByLabelText(DELETE)).toHaveValue('sofort');
                expect(panel('Live Chat').getByLabelText(DELETE)).toBeEnabled();

                await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
                expect(await screen.findByText(TITLE)).toBeVisible();
                expect(bodies).toEqual([]);
            });

            it('does not ask about a period that already was "immediately"', async () => {
                const data = deletionFixture('DSGVO_DEFAULTS');
                data.deletion!.settings = data.deletion!.settings.map((setting) =>
                    setting.key === DELETE_KEY ? { ...setting, value: 'PT0S' } : setting,
                );
                server.use(...serve(data));
                const bodies = captureSave();
                await saveAs(END, '7');
                await waitFor(() => expect(bodies).toHaveLength(1));
                expect(screen.queryByText(TITLE)).toBeNull();
            });
        });

        it('leaves out the end of forgotten chats while the UserService does not know it', async () => {
            const data = deletionFixture('DSGVO_DEFAULTS');
            data.deletion!.settings = data.deletion!.settings.filter((setting) => setting.key !== END_KEY);
            server.use(...serve(data));
            showCard();
            expect(await profile()).toBe('Aktuell: DSGVO-Vorlage');
            expect(panel('Live Chat').queryByLabelText(END)).toBeNull();
            expect(panel('Live Chat').getByLabelText(DELETE)).toHaveValue(2);
        });
    });

    describe('seconds, immediately and off (UserService#1115)', () => {
        const HANDOVER = 'deletion.caseHandover.retention';
        const withHandover = (value: string) => {
            const data = deletionFixture('DSGVO_DEFAULTS');
            data.deletion!.settings = data.deletion!.settings.map((setting) =>
                setting.key === HANDOVER ? { ...setting, value } : setting,
            );
            return data;
        };
        const editHandover = async (choice: string) => {
            await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
            const unit = panel('Fallübergaben').getAllByRole('combobox')[0];
            await userEvent.click(unit);
            await userEvent.click(await screen.findByRole('option', { name: choice }));
        };
        const captureSave = () => {
            const bodies: unknown[] = [];
            server.use(
                http.put(URL.deletion, async ({ request }) => {
                    bodies.push(await request.json());
                    return HttpResponse.json(deletionFixture('DSGVO_DEFAULTS').deletion);
                }),
            );
            return bodies;
        };

        it('shows twelve months for finished case handovers by default', async () => {
            showCard();
            await screen.findByTestId('deletion-profile');
            expect(panel('Fallübergaben').getByLabelText('Löschen nach')).toHaveValue(365);
            expect(panel('Fallübergaben').queryByText('Noch ohne Wirkung: Der Wert wird nur gespeichert.')).toBeNull();
        });

        it.each([
            ['sofort', 'PT0S'],
            ['nie (aus)', 'OFF'],
        ])('saves "%s" without an amount', async (choice, value) => {
            const bodies = captureSave();
            showCard();
            await editHandover(choice);
            expect(panel('Fallübergaben').queryByRole('spinbutton')).toBeNull();
            await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
            // "Immediately" asks first; "off" deletes nothing and saves at once.
            if (value === 'PT0S') {
                await userEvent.click(await screen.findByRole('button', { name: 'Auf „sofort“ setzen' }));
            }
            await waitFor(() =>
                expect(bodies).toEqual([{ changes: [{ key: HANDOVER, value, expectedValue: 'P365D' }], preset: null }]),
            );
        });

        it('goes from off to half a minute, and asks for the amount first', async () => {
            const bodies = captureSave();
            server.use(...serve(withHandover('OFF')));
            showCard();
            expect(await screen.findByDisplayValue('nie (aus)')).toBeVisible();
            await editHandover('Sekunden');
            await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
            expect(await screen.findByText('Bitte eine ganze Zahl ab 1 eingeben.')).toBeVisible();
            expect(bodies).toEqual([]);
            await userEvent.type(panel('Fallübergaben').getByLabelText('Löschen nach'), '30');
            await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
            await waitFor(() =>
                expect(bodies).toEqual([
                    { changes: [{ key: HANDOVER, value: 'PT30S', expectedValue: 'OFF' }], preset: null },
                ]),
            );
        });

        it('never offers "off" for a read window', async () => {
            showCard();
            await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
            await userEvent.click(panel('Mail Beratung').getAllByRole('combobox')[0]);
            expect(await screen.findByRole('option', { name: 'sofort' })).toBeVisible();
            expect(screen.queryByRole('option', { name: 'nie (aus)' })).toBeNull();
        });

        it('leaves the panel out while the UserService does not know the setting', async () => {
            const data = deletionFixture('DSGVO_DEFAULTS');
            data.deletion!.settings = data.deletion!.settings.filter((setting) => setting.key !== HANDOVER);
            server.use(...serve(data));
            showCard();
            expect(await profile()).toBe('Aktuell: DSGVO-Vorlage');
            expect(screen.queryByRole('group', { name: 'Fallübergaben' })).toBeNull();
        });
    });

    describe('read window after an account deletion (ORISO-Frontend#2974)', () => {
        const ACCOUNT_WINDOW = 'deletion.adviceSeekerAccount.readWindow';
        const PANEL = 'Kontolöschung · Ratsuchende';
        const FIELD = 'Lesefrist';

        it('shows 48 hours by default, among the accounts, and is applied already', async () => {
            showCard();
            expect(await profile()).toBe('Aktuell: DSGVO-Vorlage');
            const accounts = within(screen.getByRole('region', { name: 'Konten' }));
            const accountDeletion = within(accounts.getByRole('group', { name: PANEL }));
            expect(accountDeletion.getByLabelText(FIELD)).toHaveValue(2);
            expect(accountDeletion.getByRole('combobox')).toHaveValue('Tage');
            expect(accountDeletion.queryByText('Noch ohne Wirkung: Der Wert wird nur gespeichert.')).toBeNull();
        });

        it('says that a change reaches new account deletions, existing people included', async () => {
            showCard();
            expect(await screen.findByTestId(`validity-${ACCOUNT_WINDOW}`)).toHaveTextContent(
                `Eingestellt seit ${fixtureDate} · Eine Änderung gilt nur für spätere Kontolöschungen`,
            );
        });

        it('has a fixture that marks every read window as applied, as UserService does', () => {
            const { settings } = deletionFixture('DSGVO_DEFAULTS').deletion!;
            const readWindows = settings.filter((setting) => setting.key.endsWith('.readWindow'));
            expect(readWindows.map((setting) => [setting.key, setting.inEffect])).toEqual(
                readWindows.map((setting) => [setting.key, true]),
            );
            expect(readWindows).toHaveLength(3);
        });

        it('saves a new period as an ISO-8601 duration', async () => {
            const bodies: unknown[] = [];
            server.use(
                http.put(URL.deletion, async ({ request }) => {
                    bodies.push(await request.json());
                    const saved = deletionFixture('DSGVO_DEFAULTS').deletion!;
                    return HttpResponse.json({
                        settings: saved.settings.map((setting) =>
                            setting.key === ACCOUNT_WINDOW ? { ...setting, value: 'P14D' } : setting,
                        ),
                    });
                }),
            );
            showCard();
            await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
            const field = panel(PANEL).getByLabelText(FIELD);
            await userEvent.clear(field);
            await userEvent.type(field, '14');
            await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
            await waitFor(() =>
                expect(bodies).toEqual([
                    { changes: [{ key: ACCOUNT_WINDOW, value: 'P14D', expectedValue: 'P2D' }], preset: null },
                ]),
            );
            expect(await screen.findByText('Löschregeln gespeichert.')).toBeVisible();
            // The closed card shows what the server confirmed.
            await waitFor(() => expect(panel(PANEL).getByLabelText(FIELD)).toBeDisabled());
            expect(panel(PANEL).getByLabelText(FIELD)).toHaveValue(14);
            expect(await profile()).toBe('Aktuell: Individuell');
        });

        it('offers "immediately" but never "off", as for every read window', async () => {
            showCard();
            await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
            await userEvent.click(panel(PANEL).getByRole('combobox'));
            expect(await screen.findByRole('option', { name: 'sofort' })).toBeVisible();
            expect(screen.queryByRole('option', { name: 'nie (aus)' })).toBeNull();
        });

        it('names the account window, not a chat, when a preset is out of its range', async () => {
            const data = deletionFixture('DSGVO_DEFAULTS');
            data.deletion!.settings = data.deletion!.settings.map((setting) =>
                setting.key === ACCOUNT_WINDOW ? { ...setting, min: 'P7D', value: 'P7D' } : setting,
            );
            server.use(...serve(data));
            showCard();
            await userEvent.click(await screen.findByRole('button', { name: 'KDG-Vorlage übernehmen' }));
            await userEvent.click(await screen.findByRole('button', { name: 'Übernehmen' }));
            expect(
                await screen.findByText(
                    `KDG-Vorlage lässt sich nicht übernehmen: „${PANEL} · ${FIELD}“ erlaubt nur 7 Tage bis 30 Tage. Es wurde nichts gespeichert.`,
                ),
            ).toBeVisible();
        });

        it('leaves the panel out while the UserService does not know the setting', async () => {
            const data = deletionFixture('DSGVO_DEFAULTS');
            data.deletion!.settings = data.deletion!.settings.filter((setting) => setting.key !== ACCOUNT_WINDOW);
            server.use(...serve(data));
            showCard();
            expect(await profile()).toBe('Aktuell: DSGVO-Vorlage');
            expect(screen.queryByRole('group', { name: PANEL })).toBeNull();
        });
    });

    describe('circles of a deleted counsellor (ORISO-Frontend#2974)', () => {
        const CIRCLES = 'deletion.staffAccount.circles';
        const PANEL = 'Kontolöschung · Beratende';

        it('proposes a takeover by default, among the accounts, and says what that means', async () => {
            showCard();
            expect(await profile()).toBe('Aktuell: DSGVO-Vorlage');
            const accounts = within(screen.getByRole('region', { name: 'Konten' }));
            const staff = within(accounts.getByRole('group', { name: PANEL }));
            expect(staff.getByRole('combobox')).toHaveValue('Übernahme freiwillig');
            expect(
                staff.getByText(/schlägt ORISO für jeden Kreis und jeden Gruppenchat eine neue Leitung vor/),
            ).toBeVisible();
            expect(screen.getByTestId(`validity-${CIRCLES}`)).toHaveTextContent(
                `Eingestellt seit ${fixtureDate} · Eine Änderung gilt nur für spätere Kontolöschungen`,
            );
        });

        it('saves another rule with the value the card showed', async () => {
            const user = userEvent.setup();
            const bodies: unknown[] = [];
            server.use(
                http.put(URL.deletion, async ({ request }) => {
                    bodies.push(await request.json());
                    return HttpResponse.json(deletionFixture('DSGVO_DEFAULTS').deletion);
                }),
            );
            showCard();
            await screen.findByRole('group', { name: PANEL });
            await user.click(screen.getByRole('button', { name: /bearbeiten/i }));
            await user.click(panel(PANEL).getByRole('combobox'));
            await user.click(await screen.findByRole('option', { name: 'Übernahme ist Pflicht' }));
            expect(panel(PANEL).getByText(/erst löschen, wenn für jeden Kreis/)).toBeVisible();
            await user.click(screen.getByRole('button', { name: /speichern/i }));
            await waitFor(() =>
                expect(bodies).toEqual([
                    {
                        changes: [{ key: CIRCLES, value: 'TAKEOVER_REQUIRED', expectedValue: 'TAKEOVER_PROPOSED' }],
                        preset: null,
                    },
                ]),
            );
        });

        it('leaves the panel out while the UserService does not know the setting', async () => {
            const data = deletionFixture('DSGVO_DEFAULTS');
            data.deletion = { settings: data.deletion!.settings.filter((setting) => setting.key !== CIRCLES) };
            server.use(...serve(data));
            showCard();
            expect(await profile()).toBe('Aktuell: DSGVO-Vorlage');
            expect(screen.queryByRole('group', { name: PANEL })).not.toBeInTheDocument();
        });
    });

    it('applies a preset to every store and names it in the deletion request', async () => {
        const base = deletionFixture('DSGVO_DEFAULTS');
        const sent: Record<string, unknown> = {};
        const answer = (store: keyof typeof URL, reply: unknown) =>
            http.put(URL[store], async ({ request }) => {
                sent[store] = await request.json();
                return HttpResponse.json(reply);
            });
        const kdg = deletionFixture('KDG_DEFAULTS');
        server.use(
            answer('deletion', kdg.deletion),
            answer('accountInactivity', kdg.accountInactivity),
            answer('temporaryAccounts', kdg.temporaryAccounts),
            answer('sessionPolicy', kdg.sessionPolicy),
        );
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'KDG-Vorlage übernehmen' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Übernehmen' }));
        await waitFor(() => expect(Object.keys(sent)).toHaveLength(4));
        expect(sent.deletion).toMatchObject({ preset: 'KDG_DEFAULTS' });
        expect((sent.deletion as { changes: unknown[] }).changes).toContainEqual({
            key: 'deletion.chatType.MAIL.readWindow',
            value: 'P7D',
            expectedValue: 'P14D',
        });
        expect(sent.accountInactivity).toEqual({ askerMonths: 6, consultantMonths: 6, otherMonths: 6, revision: 3 });
        expect(sent.temporaryAccounts).toMatchObject({ callDeleteAfterMinutes: 5, revision: 5 });
        expect(sent.sessionPolicy).toMatchObject({
            asker: { inactivityMinutes: 15, staySignedInEnabled: true, staySignedInMaxDays: 7 },
            consultant: {
                staySignedInEnabled: false,
                staySignedInMaxDays: base.sessionPolicy!.consultant.staySignedInMaxDays,
            },
            revision: 7,
        });
        await waitFor(async () => expect(await profile()).toBe('Aktuell: KDG-Vorlage'));
    });

    it('checks a preset against the loaded limits before it writes any store', async () => {
        const data = deletionFixture('DSGVO_DEFAULTS');
        data.deletion!.settings = data.deletion!.settings.map((setting) =>
            setting.key === 'deletion.chatType.MAIL.readWindow' ? { ...setting, max: 'P6D' } : setting,
        );
        const sent: string[] = [];
        server.use(
            ...serve(data),
            ...Object.entries(URL).map(([store, url]) =>
                http.put(url, () => {
                    sent.push(store);
                    return HttpResponse.json({});
                }),
            ),
        );
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'KDG-Vorlage übernehmen' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Übernehmen' }));
        expect(
            await screen.findByText(
                'KDG-Vorlage lässt sich nicht übernehmen: „Mail Beratung · Lesefrist“ erlaubt nur sofort bis 6 Tage. Es wurde nichts gespeichert.',
            ),
        ).toBeVisible();
        expect(sent).toEqual([]);
    });

    it('sends nothing and reports no save when the preset is already in place', async () => {
        const sent: string[] = [];
        server.use(
            ...serve(deletionFixture('KDG_DEFAULTS')),
            ...Object.entries(URL).map(([store, url]) =>
                http.put(url, () => {
                    sent.push(store);
                    return HttpResponse.json({});
                }),
            ),
        );
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'KDG-Vorlage übernehmen' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Übernehmen' }));
        expect(
            await screen.findByText('Die Werte entsprechen bereits der KDG-Vorlage. Es wurde nichts geändert.'),
        ).toBeVisible();
        expect(screen.queryByText('Löschregeln gespeichert.')).toBeNull();
        expect(sent).toEqual([]);
    });

    it.each([
        [409, 'Jemand hat die Löschregeln gerade geändert. Bitte laden Sie neu und versuchen Sie es erneut.'],
        [400, 'Ein Wert liegt außerhalb des erlaubten Bereichs. Bitte prüfen Sie die Eingaben.'],
        [403, 'Nur Plattform-Admins dürfen die Löschregeln ändern.'],
        [500, 'Die Löschregeln konnten nicht gespeichert werden. Bitte versuchen Sie es erneut.'],
    ])('explains a %s answer without the server text', async (status, message) => {
        server.use(http.put(URL.deletion, () => new HttpResponse('plain server text', { status })));
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'KDG-Vorlage übernehmen' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Übernehmen' }));
        expect(await screen.findByText(message)).toBeVisible();
        expect(screen.queryByText('plain server text')).toBeNull();
    });

    it('says when only part of a save went through and shows what was saved', async () => {
        const kdg = deletionFixture('KDG_DEFAULTS');
        const dsgvo = deletionFixture('DSGVO_DEFAULTS');
        let written = false;
        server.use(
            // After the failure the card reads every store again: the deletion values are the saved ones.
            http.get(URL.deletion, () => HttpResponse.json(written ? kdg.deletion : dsgvo.deletion)),
            http.put(URL.deletion, () => {
                written = true;
                return HttpResponse.json(kdg.deletion);
            }),
            http.put(URL.accountInactivity, () => new HttpResponse(null, { status: 409 })),
        );
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'KDG-Vorlage übernehmen' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Übernehmen' }));
        expect(await screen.findByText(/^Ein Teil wurde gespeichert, der Rest nicht\. Jemand hat/)).toBeVisible();
        await waitFor(async () => expect(await profile()).toBe('Aktuell: Individuell'));
        expect(panel('Mail Beratung').getByLabelText('Lesefrist')).toHaveValue(7);
        expect(panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)')).toHaveValue(12);
    });

    it('keeps the unsaved part of a draft after a partial save and sends only that on retry', async () => {
        const dsgvo = deletionFixture('DSGVO_DEFAULTS');
        const saved = deletionFixture('DSGVO_DEFAULTS').deletion!;
        saved.settings = saved.settings.map((setting) =>
            setting.key === 'deletion.chatType.MAIL.readWindow' ? { ...setting, value: 'P7D' } : setting,
        );
        const deletionPuts: unknown[] = [];
        let inactivityBody: unknown;
        let inactivityAnswer = 409;
        server.use(
            http.get(URL.deletion, () => HttpResponse.json(deletionPuts.length ? saved : dsgvo.deletion)),
            http.put(URL.deletion, async ({ request }) => {
                deletionPuts.push(await request.json());
                return HttpResponse.json(saved);
            }),
            http.put(URL.accountInactivity, async ({ request }) => {
                inactivityBody = await request.json();
                if (inactivityAnswer !== 200) return new HttpResponse(null, { status: inactivityAnswer });
                return HttpResponse.json({ ...dsgvo.accountInactivity, askerMonths: 9, revision: 4 });
            }),
        );
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const readWindow = panel('Mail Beratung').getByLabelText('Lesefrist');
        await userEvent.clear(readWindow);
        await userEvent.type(readWindow, '7');
        const asker = panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)');
        await userEvent.clear(asker);
        await userEvent.type(asker, '9');
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        expect(await screen.findByText(/^Ein Teil wurde gespeichert, der Rest nicht\./)).toBeVisible();

        // The card reopens with the draft; the unsaved value is still there.
        expect(await screen.findByRole('button', { name: 'Speichern' })).toBeVisible();
        expect(panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)')).toHaveValue(9);
        expect(panel('Mail Beratung').getByLabelText('Lesefrist')).toHaveValue(7);

        inactivityAnswer = 200;
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        expect(await screen.findByText('Löschregeln gespeichert.')).toBeVisible();
        expect(inactivityBody).toEqual({ ...dsgvo.accountInactivity, askerMonths: 9 });
        // The read window was saved the first time; the retry does not send it again.
        expect(deletionPuts).toHaveLength(1);
    });
    it('keeps the draft when the retry after a partial save fails too', async () => {
        const dsgvo = deletionFixture('DSGVO_DEFAULTS');
        const saved = deletionFixture('DSGVO_DEFAULTS').deletion!;
        saved.settings = saved.settings.map((setting) =>
            setting.key === 'deletion.chatType.MAIL.readWindow' ? { ...setting, value: 'P7D' } : setting,
        );
        let deletionWritten = false;
        let failures = 0;
        server.use(
            http.get(URL.deletion, () => HttpResponse.json(deletionWritten ? saved : dsgvo.deletion)),
            http.put(URL.deletion, () => {
                deletionWritten = true;
                return HttpResponse.json(saved);
            }),
            http.put(URL.accountInactivity, async () => {
                // Slow enough for the card to render its saving state in between.
                await delay(200);
                failures += 1;
                return new HttpResponse(null, { status: 409 });
            }),
        );
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const readWindow = panel('Mail Beratung').getByLabelText('Lesefrist');
        await userEvent.clear(readWindow);
        await userEvent.type(readWindow, '7');
        const asker = panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)');
        await userEvent.clear(asker);
        await userEvent.type(asker, '9');

        const failAndCheckDraft = async (attempt: number) => {
            await userEvent.click(await screen.findByRole('button', { name: 'Speichern' }));
            await waitFor(() => expect(failures).toBe(attempt));
            await screen.findByRole('button', { name: 'Speichern' });
            expect(panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)')).toHaveValue(9);
        };
        await failAndCheckDraft(1);
        await failAndCheckDraft(2);
        // Two full save rounds: more than the 30 s default on a busy runner.
    }, 90_000);

    it("lets untouched fields take another admin's change before a retry", async () => {
        const dsgvo = deletionFixture('DSGVO_DEFAULTS');
        // Meanwhile another admin set the consultants to 6 months.
        const theirs = { ...dsgvo.accountInactivity!, consultantMonths: 6, revision: 4 };
        const bodies: unknown[] = [];
        server.use(
            http.get(URL.accountInactivity, () => HttpResponse.json(bodies.length ? theirs : dsgvo.accountInactivity)),
            http.put(URL.accountInactivity, async ({ request }) => {
                bodies.push(await request.json());
                if (bodies.length === 1) return new HttpResponse(null, { status: 409 });
                return HttpResponse.json({ ...theirs, askerMonths: 9, revision: 5 });
            }),
        );
        showCard();
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const asker = panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)');
        await userEvent.clear(asker);
        await userEvent.type(asker, '9');
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        expect(await screen.findByText(/Jemand hat die Löschregeln gerade geändert/)).toBeVisible();

        expect(await screen.findByRole('button', { name: 'Speichern' })).toBeVisible();
        await waitFor(() =>
            expect(panel('Inaktive Konten · Beratende').getByLabelText('Ohne Aktivität (Monate)')).toHaveValue(6),
        );
        expect(panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)')).toHaveValue(9);

        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        expect(await screen.findByText('Löschregeln gespeichert.')).toBeVisible();
        expect(bodies[1]).toEqual({ askerMonths: 9, consultantMonths: 6, otherMonths: 12, revision: 4 });
    });
});

describe('save base', () => {
    it('saves against the newest confirmed values when another card changed the store meanwhile', async () => {
        const onSave = vi.fn();
        const before = deletionFixture('DSGVO_DEFAULTS');
        const card = (data: DeletionCardData) => (
            <MemoryRouter>
                <DeletionSettingsCard data={data} isLoading={false} isSaving={false} readOnly={false} onSave={onSave} />
            </MemoryRouter>
        );
        const { rerender } = render(card(before));
        // The temporary-account card of the page saved its own field: new revision, same values here.
        const after = deletionFixture('DSGVO_DEFAULTS');
        after.temporaryAccounts = { ...after.temporaryAccounts!, hidePasswordField: true, revision: 6 };
        rerender(card(after));

        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const field = panel('Temporäre Gastkonten').getByLabelText('Nach dem Anruf (Minuten)');
        await userEvent.clear(field);
        await userEvent.type(field, '10');
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(onSave).toHaveBeenCalled());
        expect(onSave.mock.calls[0][0].temporaryAccounts).toMatchObject({
            callDeleteAfterMinutes: 10,
            hidePasswordField: true,
            revision: 6,
        });
    });
});

describe('draft base', () => {
    const card = (data: DeletionCardData, onSave = vi.fn()) => (
        <MemoryRouter>
            <DeletionSettingsCard data={data} isLoading={false} isSaving={false} readOnly={false} onSave={onSave} />
        </MemoryRouter>
    );

    it('keeps values that load while a draft is open out of it, so nothing unsaved looks editable', async () => {
        const onSave = vi.fn();
        const full = deletionFixture('DSGVO_DEFAULTS');
        const { rerender } = render(card({ ...full, deletion: undefined }, onSave));
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const asker = panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)');
        await userEvent.clear(asker);
        await userEvent.type(asker, '9');

        // The deletion settings arrive while the draft is open.
        rerender(card(full, onSave));
        expect(screen.queryAllByLabelText('Lesefrist')).toHaveLength(0);
        expect(screen.getAllByText('Diese Werte konnten nicht geladen werden.')).toHaveLength(2);

        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(onSave).toHaveBeenCalled());
        expect(onSave.mock.calls[0][0]).toEqual({
            accountInactivity: { ...full.accountInactivity, askerMonths: 9 },
        });
    });

    it('keeps the draft of a failed save when the data changed while it was edited', async () => {
        let fail: (() => void) | undefined;
        const onSave = vi.fn((_plan: DeletionSavePlan, options?: { onError?: () => void }) => {
            fail = options?.onError;
        });
        const { rerender } = render(card(deletionFixture('DSGVO_DEFAULTS'), onSave));
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const asker = panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)');
        await userEvent.clear(asker);
        await userEvent.type(asker, '9');
        const after = deletionFixture('DSGVO_DEFAULTS');
        after.temporaryAccounts = { ...after.temporaryAccounts!, revision: 6 };
        rerender(card(after, onSave));

        // The card closes on submit, before the caller reports that it is saving.
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(onSave).toHaveBeenCalled());
        act(() => fail!());

        await screen.findByRole('button', { name: 'Speichern' });
        expect(panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)')).toHaveValue(9);
    });

    it('retries against a newer snapshot that arrives after a failed save whose readback brought nothing', async () => {
        const plans: DeletionSavePlan[] = [];
        const onSave = vi.fn((plan: DeletionSavePlan, options?: { onError?: () => void }) => {
            plans.push(plan);
            // The first save fails, and reading the stores back fails too: the data stays as it was.
            if (plans.length === 1) options?.onError?.();
        });
        const before = deletionFixture('DSGVO_DEFAULTS');
        const { rerender } = render(card(before, onSave));
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const field = panel('Temporäre Gastkonten').getByLabelText('Nach dem Anruf (Minuten)');
        await userEvent.clear(field);
        await userEvent.type(field, '10');
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(plans).toHaveLength(1));
        await screen.findByRole('button', { name: 'Speichern' });
        // The failed readback keeps the cached values: the card renders again with the same data.
        rerender(card(deletionFixture('DSGVO_DEFAULTS'), onSave));

        // Later a newer snapshot lands while the draft is still open.
        const after = deletionFixture('DSGVO_DEFAULTS');
        after.temporaryAccounts = { ...after.temporaryAccounts!, hidePasswordField: true, revision: 6 };
        rerender(card(after, onSave));

        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(plans).toHaveLength(2));
        expect(plans[1].temporaryAccounts).toMatchObject({
            callDeleteAfterMinutes: 10,
            hidePasswordField: true,
            revision: 6,
        });
    });

    it('keeps following after a recovery that only brought the store that was saved', async () => {
        const plans: DeletionSavePlan[] = [];
        let fail: (() => void) | undefined;
        const onSave = vi.fn((plan: DeletionSavePlan, options?: { onError?: () => void }) => {
            plans.push(plan);
            fail = options?.onError;
        });
        const before = deletionFixture('DSGVO_DEFAULTS');
        const { rerender } = render(card(before, onSave));
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const asker = panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)');
        await userEvent.clear(asker);
        await userEvent.type(asker, '9');
        const call = panel('Temporäre Gastkonten').getByLabelText('Nach dem Anruf (Minuten)');
        await userEvent.clear(call);
        await userEvent.type(call, '10');
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(plans).toHaveLength(1));

        // Account inactivity was saved; the guest accounts failed and so did reading them back.
        const partial = deletionFixture('DSGVO_DEFAULTS');
        partial.accountInactivity = { ...partial.accountInactivity!, askerMonths: 9, revision: 20 };
        act(() => fail!());
        await screen.findByRole('button', { name: 'Speichern' });
        rerender(card(partial, onSave));

        // Their newer state arrives later, while the draft is still open.
        const after = { ...partial, temporaryAccounts: { ...partial.temporaryAccounts!, revision: 6 } };
        rerender(card(after, onSave));
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(plans).toHaveLength(2));
        expect(plans[1].temporaryAccounts).toMatchObject({ callDeleteAfterMinutes: 10, revision: 6 });
        expect(plans[1].accountInactivity).toBeUndefined();
    });

    /** Changes the consultants' maximum to 10 days, fails the save, then another admin's "off" arrives. */
    const switchedOffMeanwhile = async (onSave: ReturnType<typeof vi.fn>) => {
        const before = deletionFixture('DSGVO_DEFAULTS');
        const { rerender } = render(card(before, onSave));
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        const maxDays = panel('Beratende').getByLabelText('Höchstens (Tage)');
        await userEvent.clear(maxDays);
        await userEvent.type(maxDays, '10');
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
        const after = deletionFixture('DSGVO_DEFAULTS');
        after.sessionPolicy = {
            ...after.sessionPolicy!,
            consultant: { ...after.sessionPolicy!.consultant, staySignedInEnabled: false },
            revision: 8,
        };
        rerender(card(after, onSave));
        return after;
    };
    /** The first save fails; the ones after it go through. */
    const failFirst = () => {
        let calls = 0;
        return vi.fn((_plan: DeletionSavePlan, options?: { onError?: () => void }) => {
            calls += 1;
            if (calls === 1) options?.onError?.();
        });
    };

    it('does not drop a changed maximum when another admin turned "stay signed in" off meanwhile', async () => {
        const onSave = failFirst();
        await switchedOffMeanwhile(onSave);
        const consultant = panel('Beratende');
        expect(await consultant.findByText(/Jemand hat „Angemeldet bleiben“ inzwischen ausgeschaltet/)).toBeVisible();
        // Not turned on again on its own.
        expect(consultant.getByRole('switch', { name: '„Angemeldet bleiben“ anbieten' })).not.toBeChecked();

        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        expect(
            await screen.findByText('Bitte entscheiden Sie erst, was mit der geänderten Höchstdauer geschehen soll.'),
        ).toBeVisible();
        expect(onSave).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('button', { name: 'Speichern' })).toBeVisible();
    });

    it('saves the maximum once the admin turns the option on again', async () => {
        const onSave = failFirst();
        await switchedOffMeanwhile(onSave);
        const consultant = panel('Beratende');
        await userEvent.click(await consultant.findByRole('switch', { name: '„Angemeldet bleiben“ anbieten' }));
        expect(consultant.getByLabelText('Höchstens (Tage)')).toHaveValue(10);
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
        expect(onSave.mock.calls[1][0].sessionPolicy).toMatchObject({
            consultant: { staySignedInEnabled: true, staySignedInMaxDays: 10 },
            revision: 8,
        });
    });

    it('lets the admin discard the changed maximum and keep the option off', async () => {
        const onSave = failFirst();
        await switchedOffMeanwhile(onSave);
        const consultant = panel('Beratende');
        await userEvent.click(await consultant.findByRole('button', { name: 'Änderung verwerfen' }));
        expect(consultant.queryByText(/Jemand hat „Angemeldet bleiben“ inzwischen ausgeschaltet/)).toBeNull();
        expect(consultant.getByRole('switch', { name: '„Angemeldet bleiben“ anbieten' })).not.toBeChecked();
        // The discarded maximum was the only edit: the next save has nothing left to send.
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        expect(await screen.findByRole('button', { name: 'Bearbeiten' })).toBeVisible();
        expect(onSave).toHaveBeenCalledTimes(1);
    });

    it('sends neither the discarded maximum nor the option with the next save', async () => {
        const onSave = failFirst();
        await switchedOffMeanwhile(onSave);
        await userEvent.click(await panel('Beratende').findByRole('button', { name: 'Änderung verwerfen' }));
        const field = panel('Mail Beratung').getByLabelText('Lesefrist');
        await userEvent.clear(field);
        await userEvent.type(field, '7');
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
        const plan: DeletionSavePlan = onSave.mock.calls[1][0];
        expect(plan.sessionPolicy).toBeUndefined();
        expect(plan.deletion?.changes).toEqual([
            { key: 'deletion.chatType.MAIL.readWindow', value: 'P7D', expectedValue: 'P14D' },
        ]);
    });

    describe('an agreement to "immediately" that led to no save', () => {
        const TITLE = 'Fristen auf „sofort“ setzen?';
        const setLiveChatToImmediately = async () => {
            await userEvent.click(panel('Live Chat').getAllByRole('combobox')[1]);
            await userEvent.click(await screen.findByRole('option', { name: 'sofort' }));
        };
        const save = () => userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        const agree = () => userEvent.click(screen.getByRole('button', { name: 'Auf „sofort“ setzen' }));

        it('is asked for again after the save was blocked by an undecided conflict', async () => {
            const onSave = failFirst();
            const before = deletionFixture('DSGVO_DEFAULTS');
            const { rerender } = render(card(before, onSave));
            await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
            const maxDays = panel('Beratende').getByLabelText('Höchstens (Tage)');
            await userEvent.clear(maxDays);
            await userEvent.type(maxDays, '10');
            await save();
            await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
            await setLiveChatToImmediately();
            await save();
            expect(await screen.findByText(TITLE)).toBeVisible();

            // Another admin's "off" arrives while the question is open.
            const after = deletionFixture('DSGVO_DEFAULTS');
            after.sessionPolicy = {
                ...after.sessionPolicy!,
                consultant: { ...after.sessionPolicy!.consultant, staySignedInEnabled: false },
                revision: 8,
            };
            rerender(card(after, onSave));
            await agree();
            expect(
                await screen.findByText(
                    'Bitte entscheiden Sie erst, was mit der geänderten Höchstdauer geschehen soll.',
                ),
            ).toBeVisible();

            await userEvent.click(await panel('Beratende').findByRole('button', { name: 'Änderung verwerfen' }));
            await save();
            expect(await screen.findByText(TITLE)).toBeVisible();
            expect(onSave).toHaveBeenCalledTimes(1);
        });

        it('is asked for again in the next draft when the form refused the agreed save', async () => {
            const onSave = failFirst();
            const { rerender } = render(card(deletionFixture('DSGVO_DEFAULTS'), onSave));
            await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
            const readWindow = panel('Mail Beratung').getByLabelText('Lesefrist');
            await userEvent.clear(readWindow);
            await userEvent.type(readWindow, '20');
            await save();
            await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
            await setLiveChatToImmediately();
            await save();
            expect(await screen.findByText(TITLE)).toBeVisible();

            // The server lowers the limit while the question is open, so the draft is no longer valid.
            const after = deletionFixture('DSGVO_DEFAULTS');
            after.deletion!.settings = after.deletion!.settings.map((setting) =>
                setting.key === 'deletion.chatType.MAIL.readWindow' ? { ...setting, max: 'P15D' } : setting,
            );
            rerender(card(after, onSave));
            await agree();
            expect(await screen.findByText(/^Erlaubt: .* bis 15 Tage\.$/)).toBeVisible();

            await userEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
            await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
            await setLiveChatToImmediately();
            await save();
            expect(await screen.findByText(TITLE)).toBeVisible();
            expect(onSave).toHaveBeenCalledTimes(1);
        });
    });

    it('shows the values that loaded meanwhile once the draft is closed', async () => {
        const full = deletionFixture('DSGVO_DEFAULTS');
        const { rerender } = render(card({ ...full, deletion: undefined }));
        await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
        rerender(card(full));
        await userEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
        expect(await panel('Mail Beratung').findByLabelText('Lesefrist')).toHaveValue(14);
    });
});

describe('rebaseDraft', () => {
    it('moves untouched fields to the new base and keeps what the user changed', () => {
        const oldBase = { accountInactivity_askerMonths: 12, accountInactivity_consultantMonths: 12 };
        const newBase = { accountInactivity_askerMonths: 12, accountInactivity_consultantMonths: 6 };
        const draft = { accountInactivity_askerMonths: 9, accountInactivity_consultantMonths: 12 };
        expect(rebaseDraft(draft, oldBase, newBase)).toEqual({ accountInactivity_consultantMonths: 6 });
    });

    it('treats amount and unit of a duration as one field', () => {
        const amount = 'deletion_chatType_MAIL_readWindow_amount';
        const unit = 'deletion_chatType_MAIL_readWindow_unit';
        const oldBase = { [amount]: 14, [unit]: 'days' as const };
        const newBase = { [amount]: 12, [unit]: 'hours' as const };
        // Only the amount was typed: the unit must not jump to the new base's unit.
        expect(rebaseDraft({ [amount]: 7, [unit]: 'days' }, oldBase, newBase)).toEqual({});
        expect(rebaseDraft({ ...oldBase }, oldBase, newBase)).toEqual(newBase);
    });
});

describe('loading', () => {
    it('reports a failed load of the deletion settings', async () => {
        server.use(http.get(URL.deletion, () => new HttpResponse(null, { status: 500 })));
        showCard();
        expect(await screen.findByText('Die Löschregeln konnten nicht geladen werden.')).toBeInTheDocument();
        expect(screen.queryByTestId('deletion-profile')).toBeNull();
    });

    it('keeps the stores that loaded editable when the deletion settings fail', async () => {
        const sent: Record<string, unknown> = {};
        const dsgvo = deletionFixture('DSGVO_DEFAULTS');
        server.use(
            http.get(URL.deletion, () => new HttpResponse(null, { status: 500 })),
            http.put(URL.deletion, async ({ request }) => {
                sent.deletion = await request.json();
                return HttpResponse.json({});
            }),
            http.put(URL.accountInactivity, async ({ request }) => {
                sent.accountInactivity = await request.json();
                return HttpResponse.json({ ...dsgvo.accountInactivity, askerMonths: 9, revision: 4 });
            }),
        );
        showCard();
        expect(await screen.findByText('Die Löschregeln konnten nicht geladen werden.')).toBeInTheDocument();
        expect(screen.getAllByText('Diese Werte konnten nicht geladen werden.')).toHaveLength(2);
        expect(screen.getByRole('button', { name: 'KDG-Vorlage übernehmen' })).toBeDisabled();
        expect(panel('Beratende').getByLabelText('Höchstens (Tage)')).toHaveValue(30);

        await userEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
        const asker = panel('Inaktive Konten · Ratsuchende').getByLabelText('Ohne Aktivität (Monate)');
        await userEvent.clear(asker);
        await userEvent.type(asker, '9');
        await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
        await waitFor(() => expect(sent.accountInactivity).toEqual({ ...dsgvo.accountInactivity, askerMonths: 9 }));
        expect(sent.deletion).toBeUndefined();
    });
});

describe('presets with a store missing', () => {
    it('blocks the presets while a store failed to load, and says why', async () => {
        server.use(http.get(URL.sessionPolicy, () => new HttpResponse(null, { status: 500 })));
        showCard();
        expect(
            await screen.findByText('Die Vorlagen sind gesperrt, bis alle Werte dieser Seite geladen sind.'),
        ).toBeVisible();
        expect(screen.getByRole('button', { name: 'KDG-Vorlage übernehmen' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'DSGVO-Vorlage übernehmen' })).toBeDisabled();
        // Without the sign-in rules the card cannot tell which profile is in place.
        expect(screen.queryByTestId('deletion-profile')).toBeNull();
    });

    it('locks the presets when an older TenantService refuses the platform admin the sign-in rules', async () => {
        // A TenantService without the session-policy routes denies them with 403.
        server.use(http.get(URL.sessionPolicy, () => new HttpResponse(null, { status: 403 })));
        showCard();
        expect(
            await screen.findByText('Die Vorlagen sind gesperrt, bis alle Werte dieser Seite geladen sind.'),
        ).toBeVisible();
        expect(screen.getByRole('button', { name: 'KDG-Vorlage übernehmen' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'DSGVO-Vorlage übernehmen' })).toBeDisabled();
        expect(screen.queryByTestId('deletion-profile')).toBeNull();
        expect(screen.queryByText('Diese Werte sieht nur der Plattform-Admin.')).toBeNull();
        expect(screen.getByText('Diese Werte konnten nicht geladen werden.')).toBeInTheDocument();
    });

    it('locks the presets when a reload failed, although the last values are still shown', async () => {
        // React Query keeps the cached data when a refetch fails: the store reports "failed" with data.
        const onSave = vi.fn();
        const data = deletionFixture('DSGVO_DEFAULTS');
        const card = (props: { unavailable?: object; error?: unknown }) => (
            <MemoryRouter>
                <DeletionSettingsCard
                    data={data}
                    isLoading={false}
                    isSaving={false}
                    readOnly={false}
                    onSave={onSave}
                    {...props}
                />
            </MemoryRouter>
        );
        const { rerender } = render(card({ unavailable: { accountInactivity: 'failed' } }));
        expect(
            await screen.findByText('Die Vorlagen sind gesperrt, bis alle Werte dieser Seite geladen sind.'),
        ).toBeVisible();
        expect(screen.getByRole('button', { name: 'KDG-Vorlage übernehmen' })).toBeDisabled();
        rerender(card({ error: new Error('FAILED') }));
        expect(screen.getByRole('button', { name: 'KDG-Vorlage übernehmen' })).toBeDisabled();
    });

    it('checks again on confirm, because a store can fail while the dialog is open', async () => {
        const onSave = vi.fn();
        const card = (data: DeletionCardData, unavailable = {}) => (
            <MemoryRouter>
                <DeletionSettingsCard
                    data={data}
                    unavailable={unavailable}
                    isLoading={false}
                    isSaving={false}
                    readOnly={false}
                    onSave={onSave}
                />
            </MemoryRouter>
        );
        const data = deletionFixture('DSGVO_DEFAULTS');
        const { rerender } = render(card(data));
        await userEvent.click(await screen.findByRole('button', { name: 'KDG-Vorlage übernehmen' }));
        await screen.findByRole('button', { name: 'Übernehmen' });
        rerender(card({ ...data, sessionPolicy: undefined }, { sessionPolicy: 'failed' }));
        await userEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
        expect(
            await screen.findAllByText('Die Vorlagen sind gesperrt, bis alle Werte dieser Seite geladen sind.'),
        ).not.toHaveLength(0);
        expect(onSave).not.toHaveBeenCalled();
    });
});

describe('field labels', () => {
    // A label stands before its duration: "nach … nach 2 Tage" / "after … after 2 days" reads twice.
    it.each([
        ['de', /\bnach\b.*\bnach\b/i],
        ['en', /\bafter\b.*\bafter\b/i],
    ])('name the point in time once (%s)', (language, twice) => {
        const locale: Record<string, string> = JSON.parse(
            readFileSync(resolve(__dirname, `../../../locales/${language}/translation.json`), 'utf8'),
        );
        const labels = Object.entries(locale)
            .filter(([key]) => /^globalSettings\.deletion\.(key\.|temporary\.call)/.test(key))
            .map(([, label]) => label);
        expect(labels.length).toBeGreaterThan(5);
        expect(labels.filter((label) => twice.test(label))).toEqual([]);
    });
});
