import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vite-plus/test';
import { SnackbarHost } from '../../Snackbar';
import i18n from '../../../i18n';
import { setSessionTokens, clearSessionTokens } from '../../../api/auth/tokenSessionStore';
import type { SessionPolicyChange, SessionPolicySettings } from '../../../types/SessionPolicySettings';
import { SessionPolicySettingsCard, SessionPolicySettingsCardContainer } from '.';

const initial: SessionPolicySettings = {
    asker: { inactivityMinutes: 30, staySignedInEnabled: false, staySignedInMaxDays: 30 },
    consultant: { inactivityMinutes: 30, staySignedInEnabled: false, staySignedInMaxDays: 30 },
    revision: 0,
};
const log: SessionPolicyChange[] = [
    {
        userType: 'asker',
        setting: 'inactivityMinutes',
        oldValue: null,
        newValue: '30',
        changedByName: null,
        effectiveFrom: '2026-11-21T09:00:00Z',
    },
    {
        userType: 'asker',
        setting: 'inactivityMinutes',
        oldValue: '30',
        newValue: '60',
        changedByName: 'Plattform Admin',
        effectiveFrom: '2026-12-01T10:00:00Z',
    },
];
const server = setupServer(
    http.get('*/controls/session-policy', () => HttpResponse.json(initial)),
    http.get('*/controls/session-policy/history', () => HttpResponse.json([])),
);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());
afterEach(() => {
    cleanup();
    server.resetHandlers();
    clearSessionTokens();
});

const signIn = (tenantId: number) =>
    setSessionTokens(
        `header.${btoa(
            JSON.stringify({ realm_access: { roles: ['agency-admin', 'tenant-admin'] }, tenantId }),
        )}.signature`,
        null,
    );
beforeEach(async () => {
    render(<SnackbarHost />);
    signIn(0);
    await i18n.changeLanguage('de');
});
const showSettings = () =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <SessionPolicySettingsCardContainer />
        </QueryClientProvider>,
    );

it('shows the confirmed values of both user types and says who may change them', async () => {
    showSettings();
    expect(await screen.findByLabelText('Ratsuchende abmelden nach (Minuten)')).toHaveValue(30);
    expect(screen.getByLabelText('Beratende abmelden nach (Minuten)')).toHaveValue(30);
    expect(screen.getByRole('switch', { name: 'Ratsuchenden „Angemeldet bleiben“ anbieten' })).not.toBeChecked();
    expect(screen.queryByLabelText('Ratsuchende bleiben höchstens angemeldet (Tage)')).toBeNull();
    expect(
        screen.getByText('Nur Plattform-Admins können diese Werte ändern. Organisationen können das nicht.'),
    ).toBeVisible();
    expect(await screen.findByText('Bisher wurde nichts geändert. Es gelten die Standardwerte.')).toBeVisible();
});

it('renders nothing and asks the server nothing for an organisation admin', async () => {
    signIn(7);
    server.use(
        http.get('*/controls/session-policy', () => HttpResponse.error()),
        http.get('*/controls/session-policy/history', () => HttpResponse.error()),
    );
    const view = showSettings();
    expect(view.container).toBeEmptyDOMElement();
});

it('saves both user types with the revision it read, 15 minutes included', async () => {
    let stored = initial;
    let sent: unknown;
    server.use(
        http.get('*/controls/session-policy', () => HttpResponse.json(stored)),
        http.put('*/controls/session-policy', async ({ request }) => {
            sent = await request.json();
            stored = { ...(sent as SessionPolicySettings), revision: 1 };
            return HttpResponse.json(stored);
        }),
    );
    showSettings();
    await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
    const minutes = screen.getByLabelText('Ratsuchende abmelden nach (Minuten)');
    await userEvent.clear(minutes);
    await userEvent.type(minutes, '15');
    await userEvent.click(screen.getByRole('switch', { name: 'Ratsuchenden „Angemeldet bleiben“ anbieten' }));
    const days = screen.getByLabelText('Ratsuchende bleiben höchstens angemeldet (Tage)');
    await userEvent.clear(days);
    await userEvent.type(days, '180');
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() =>
        expect(sent).toEqual({
            asker: { inactivityMinutes: 15, staySignedInEnabled: true, staySignedInMaxDays: 180 },
            consultant: { inactivityMinutes: 30, staySignedInEnabled: false, staySignedInMaxDays: 30 },
            revision: 0,
        }),
    );
    expect(await screen.findByText('Die Einstellungen zur Abmeldung wurden gespeichert.')).toBeVisible();
});

it('refuses minutes that are no step of 15 and more than 30 days for counsellors', async () => {
    let saved = false;
    server.use(
        http.put('*/controls/session-policy', () => {
            saved = true;
            return HttpResponse.json(initial);
        }),
    );
    showSettings();
    await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
    const minutes = screen.getByLabelText('Beratende abmelden nach (Minuten)');
    await userEvent.clear(minutes);
    await userEvent.type(minutes, '40');
    await userEvent.click(screen.getByRole('switch', { name: 'Beratenden „Angemeldet bleiben“ anbieten' }));
    const days = screen.getByLabelText('Beratende bleiben höchstens angemeldet (Tage)');
    await userEvent.clear(days);
    await userEvent.type(days, '31');
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(await screen.findByText('Ein Vielfaches von 15 eingeben, höchstens 600 Minuten.')).toBeVisible();
    expect(screen.getByText('Eine ganze Zahl von 1 bis 30 eingeben.')).toBeVisible();
    expect(saved).toBe(false);
});

it('only asks for the days once "stay signed in" is offered, and keeps the stored days otherwise', async () => {
    let sent: unknown;
    server.use(
        http.put('*/controls/session-policy', async ({ request }) => {
            sent = await request.json();
            return HttpResponse.json({ ...(sent as SessionPolicySettings), revision: 1 });
        }),
    );
    showSettings();
    await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
    expect(screen.queryByLabelText('Ratsuchende bleiben höchstens angemeldet (Tage)')).toBeNull();
    await userEvent.click(screen.getByRole('switch', { name: 'Ratsuchenden „Angemeldet bleiben“ anbieten' }));
    expect(screen.getByLabelText('Ratsuchende bleiben höchstens angemeldet (Tage)')).toHaveValue(30);
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() =>
        expect(sent).toEqual({
            asker: { inactivityMinutes: 30, staySignedInEnabled: true, staySignedInMaxDays: 30 },
            consultant: { inactivityMinutes: 30, staySignedInEnabled: false, staySignedInMaxDays: 30 },
            revision: 0,
        }),
    );
});

it('shows from the audit log which value applied from when to when', async () => {
    server.use(http.get('*/controls/session-policy/history', () => HttpResponse.json(log)));
    showSettings();
    const table = await screen.findByRole('table', { name: 'Änderungsprotokoll' });
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(3));
    const [, current, previous] = within(table).getAllByRole('row');
    expect(within(current).getByText('Ratsuchende: Abmeldung nach Inaktivität (Minuten)')).toBeVisible();
    expect(within(current).getByText('60')).toBeVisible();
    expect(within(current).getByText('gilt weiterhin')).toBeVisible();
    expect(within(current).getByText('Plattform Admin')).toBeVisible();
    expect(within(previous).getByText('30')).toBeVisible();
    expect(within(previous).getByText('System')).toBeVisible();
    // The earlier value ended when the later one began.
    expect(within(previous).getAllByText(/2026/)).toHaveLength(2);
    expect(within(previous).queryByText('gilt weiterhin')).toBeNull(); // Stacked on a phone the headings are hidden, so each value carries its column name.
    const columnHeadings = within(table)
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent);
    const stackedLabels = [...current.querySelectorAll('td > span[aria-hidden="true"]')].map(
        (label) => label.textContent,
    );
    expect(stackedLabels).toEqual(columnHeadings.slice(1));
});

it('says so when the audit log cannot be loaded, and keeps the settings usable', async () => {
    server.use(http.get('*/controls/session-policy/history', () => new HttpResponse(null, { status: 500 })));
    showSettings();
    expect(await screen.findByLabelText('Ratsuchende abmelden nach (Minuten)')).toHaveValue(30);
    expect(await screen.findByText('Das Änderungsprotokoll konnte nicht geladen werden.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Bearbeiten' })).toBeEnabled();
});

it('reports a concurrent change and reloads the confirmed values', async () => {
    let reads = 0;
    server.use(
        http.get('*/controls/session-policy', () => {
            reads += 1;
            return HttpResponse.json(initial);
        }),
        http.put('*/controls/session-policy', () => new HttpResponse(null, { status: 409 })),
    );
    showSettings();
    await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
    const minutes = screen.getByLabelText('Ratsuchende abmelden nach (Minuten)');
    await userEvent.clear(minutes);
    await userEvent.type(minutes, '60');
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(
        await screen.findByText('Die Einstellungen wurden inzwischen geändert. Seite neu laden und erneut versuchen.'),
    ).toBeVisible();
    await waitFor(() => expect(reads).toBe(2));
});

it('saves a draft with the revision it was opened on, so a newer server value is not overwritten', async () => {
    const onSave = vi.fn();
    const card = (data: SessionPolicySettings) => (
        <SessionPolicySettingsCard data={data} isLoading={false} isSaving={false} error={null} onSave={onSave} />
    );
    const view = render(card(initial));
    await userEvent.click(await screen.findByRole('button', { name: 'Bearbeiten' }));
    const minutes = screen.getByLabelText('Ratsuchende abmelden nach (Minuten)');
    await userEvent.clear(minutes);
    await userEvent.type(minutes, '60');
    // Another administrator saved meanwhile and a refetch brought it in while the draft is open.
    view.rerender(
        card({
            asker: { ...initial.asker },
            consultant: { ...initial.consultant, inactivityMinutes: 90 },
            revision: 1,
        }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toEqual({
        asker: { inactivityMinutes: 60, staySignedInEnabled: false, staySignedInMaxDays: 30 },
        consultant: { inactivityMinutes: 30, staySignedInEnabled: false, staySignedInMaxDays: 30 },
        revision: 0,
    });
});
