import React from 'react';
// antd's static message API is a silent no-op under React 19 without this patch
// (the app imports it in src/index.tsx; tests asserting on message text need it too).
import '@ant-design/v5-patch-for-react-19';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SnackbarHost } from '../../components/Snackbar';
import splitButtonStyles from '../../components/GlobalSearch/splitButton.module.scss';
// Imported statically, NOT with `await import(...)` inside a test: every `vi.mock`
// below is hoisted above this line, so the mocks still apply, while a dynamic
// import would bill the transform + evaluation of this tab's module graph
// (~12.5s idle, 15.4s under a 4-worker run) to whichever test happens to load it
// first. That is what timed out AccountInvitesTab.test.tsx on CI.
import { CounsellorInvitesTab, TenantInvitesTab } from './AccountInvitesTab';

// CI runners are heavily contended; the 1s default for findBy*/waitFor flakes there.
configure({ asyncUtilTimeout: 10_000 });

// antd's Modal/Dropdown/Table query matchMedia, which jsdom does not implement.
window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
})) as typeof window.matchMedia;

// Interpolating t-mock so counts and e-mail lists land in the asserted strings.
const t = (key: string, fallback?: string | Record<string, unknown>, options?: Record<string, unknown>) => {
    let text = typeof fallback === 'string' ? fallback : key;
    const values = typeof fallback === 'object' ? fallback : options;
    Object.entries(values ?? {}).forEach(([name, value]) => {
        text = text.replaceAll(`{{${name}}}`, String(value));
    });
    return text;
};

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t }),
}));

// Unlike the composer/tab tests, the REAL ListingTable renders here — the row
// checkboxes (antd rowSelection) are exactly what is under test.
vi.mock('./EmailTemplatesDialog', () => ({
    EmailTemplatesDialog: () => null,
}));

const mocks = vi.hoisted(() => ({
    previewInviteEmailTemplateContent: vi.fn().mockResolvedValue({
        subject: 'preview',
        html: '<html><body>preview</body></html>',
        plainText: 'preview',
    }),
    listAccountInvites: vi.fn(),
    createAccountInvite: vi.fn(),
    sendAccountInvite: vi.fn(),
    resendAccountInvite: vi.fn(),
    deleteAccountInvite: vi.fn(),
    listInviteEmailTemplates: vi.fn(),
    searchTenantData: vi.fn(),
    parseUserAuthInfo: vi.fn(),
}));

vi.mock('../../api/accountInvites/dpaConfirmations', () => ({
    listDpaConfirmations: vi.fn().mockResolvedValue([]),
}));
vi.mock('../../api/accountInvites/accountInvites', () => ({
    accountInviteAcceptBaseUrl: 'https://admin.example/account-invite',
    acceptBaseUrlForRole: () => 'https://admin.example/account-invite',
    listAccountInvites: mocks.listAccountInvites,
    createAccountInvite: mocks.createAccountInvite,
    sendAccountInvite: mocks.sendAccountInvite,
    resendAccountInvite: mocks.resendAccountInvite,
    deleteAccountInvite: mocks.deleteAccountInvite,
    listInviteEmailTemplates: mocks.listInviteEmailTemplates,
    // E2: the editor's preview is rendered by the backend. Without this the real
    // fetch would run under jsdom — which is a load-dependent hang, not an
    // honest failure. (Same omission #751 had; see the preview mock there.)
    previewInviteEmailTemplateContent: mocks.previewInviteEmailTemplateContent,
}));

vi.mock('../../api/tenant/searchTenantData', () => ({
    searchTenantData: mocks.searchTenantData,
}));

vi.mock('../../utils/parseUserAuthInfo', () => ({
    parseUserAuthInfo: mocks.parseUserAuthInfo,
}));

const TEMPLATE = {
    id: 7,
    kind: 'COUNSELLOR_INVITE',
    name: 'Standard',
    language: 'de',
    subject: 'S',
    body: 'B',
    active: true,
    createDate: '2026-07-01T00:00:00Z',
    updateDate: null,
};

const invite = (id: number, inviteStatus: string, recipientEmail = `person${id}@example.org`) => ({
    id,
    targetRole: 'COUNSELLOR',
    tenantId: 1,
    recipientEmail,
    firstName: null,
    lastName: null,
    agencyId: null,
    departmentId: null,
    provisioningStatus: null,
    inviteStatus,
    emailVerificationStatus: 'PENDING',
    // A successful send always records a SENT delivery; null would read as unconfirmed.
    emailDeliveryStatus: inviteStatus === 'EMAIL_SENT' ? 'SENT' : null,
    twoFactorStatus: 'NOT_REQUIRED',
    accessGateStatus: 'BLOCKED_INVITE',
    expiresAt: null,
    acceptedAt: null,
    revokedAt: null,
    supersededAt: null,
    twoFactorWaivedBy: null,
    twoFactorWaivedAt: null,
    twoFactorWaiverReason: null,
    createDate: '2026-07-01T00:00:00Z',
});

const invitesPage = (content: unknown[]) => ({
    content,
    totalElements: content.length,
    totalPages: 1,
    page: 0,
    size: 20,
});

// Explicit server responses keep these UI tests independent of the backend matcher.
const serverSearchReplies = (all: unknown[], responses: Record<string, unknown[]>) => {
    mocks.listAccountInvites.mockImplementation(async ({ query }: { query?: string }) =>
        invitesPage(query ? responses[query] ?? [] : all),
    );
};

const MIXED_INVITES = [invite(21, 'DRAFT'), invite(22, 'EMAIL_SENT'), invite(23, 'ACCEPTED'), invite(24, 'REVOKED')];

const renderCounsellorTab = () => render(<CounsellorInvitesTab />);

const renderTenantTab = () => render(<TenantInvitesTab />);

const rowCheckbox = async (email: string) => {
    const row = (await screen.findByText(email)).closest('tr') as HTMLElement;
    return within(row).getByRole('checkbox');
};

// Feedback is a snackbar: mount the host the app mounts once, for every describe below.
beforeEach(() => {
    render(<SnackbarHost />);
});

describe('AccountInvitesTab bulk selection (#316)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.localStorage.clear();
        mocks.parseUserAuthInfo.mockReturnValue({});
        mocks.listInviteEmailTemplates.mockResolvedValue([TEMPLATE]);
        mocks.listAccountInvites.mockResolvedValue(invitesPage(MIXED_INVITES));
    });

    it('renders the German send-state chips for every invite status', async () => {
        mocks.listAccountInvites.mockResolvedValue(
            invitesPage([...MIXED_INVITES, invite(25, 'EXPIRED'), invite(26, 'SUPERSEDED')]),
        );
        renderCounsellorTab();

        // Scoped to the table: the same labels also exist as filter chips above it.
        await screen.findByText('person21@example.org');
        const table = within(screen.getByRole('table'));
        expect(table.getByText('Draft')).toBeInTheDocument();
        expect(table.getByText('Gesendet')).toBeInTheDocument();
        expect(table.getByText('Angenommen')).toBeInTheDocument();
        expect(table.getByText('Widerrufen')).toBeInTheDocument();
        expect(table.getByText('Abgelaufen')).toBeInTheDocument();
        expect(table.getByText('Ersetzt')).toBeInTheDocument();
    });

    it('only offers checkboxes for DRAFT and EMAIL_SENT rows; terminal rows are disabled', async () => {
        renderCounsellorTab();

        expect(await rowCheckbox('person21@example.org')).toBeEnabled();
        expect(await rowCheckbox('person22@example.org')).toBeEnabled();
        expect(await rowCheckbox('person23@example.org')).toBeDisabled();
        expect(await rowCheckbox('person24@example.org')).toBeDisabled();
    });

    // Same headroom as the revocation chain below: this drives two antd menus
    // plus row checkboxes and has hit the 30s default on slow CI runners
    // (flaked on the #997 PR with the identical commit green in sibling runs).
    it(
        'disables "Ausgewählte löschen" without a selection and surfaces the selection count',
        { timeout: 90_000 },
        async () => {
            renderCounsellorTab();
            const user = userEvent.setup();

            await user.click(await screen.findByRole('button', { name: 'Weitere Aktionen' }));
            const disabledEntry = await screen.findByRole('menuitem', { name: /Ausgewählte löschen/ });
            expect(disabledEntry).toHaveAttribute('aria-disabled', 'true');
            await user.keyboard('{Escape}');

            await user.click(await rowCheckbox('person21@example.org'));
            await user.click(await rowCheckbox('person22@example.org'));
            expect(await screen.findByText('2 ausgewählt')).toBeInTheDocument();

            await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
            const enabledEntry = await screen.findByRole('menuitem', { name: /Ausgewählte löschen/ });
            expect(enabledEntry).not.toHaveAttribute('aria-disabled', 'true');
        },
    );

    // Longest interaction chain in the file — CI runners need headroom beyond the 30s default.
    it(
        'confirming the dialog deletes each selected id and collects failures into one summary',
        { timeout: 90_000 },
        async () => {
            // The server drops a deleted row; a failed delete keeps it.
            let listed = MIXED_INVITES;
            mocks.listAccountInvites.mockImplementation(async () => invitesPage(listed));
            mocks.deleteAccountInvite.mockImplementation((id: number) => {
                if (id === 22) return Promise.reject(new Error('boom'));
                listed = listed.filter((row) => row.id !== id);
                return Promise.resolve();
            });
            renderCounsellorTab();
            const user = userEvent.setup();

            await user.click(await rowCheckbox('person21@example.org'));
            await user.click(await rowCheckbox('person22@example.org'));
            await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
            await user.click(await screen.findByRole('menuitem', { name: /Ausgewählte löschen/ }));

            // House modal: title/body/labels resolve via i18n keys (ORISO-Admin#1522: a real
            // delete — the rows leave the list).
            expect(await screen.findByText('links.bulk.deleteConfirmTitle')).toBeInTheDocument();
            expect(screen.getByText('links.bulk.deleteConfirmBody')).toBeInTheDocument();
            expect(mocks.deleteAccountInvite).not.toHaveBeenCalled();

            await user.click(screen.getByRole('button', { name: 'links.bulk.deleteConfirmOk' }));

            await waitFor(() => expect(mocks.deleteAccountInvite).toHaveBeenCalledTimes(2));
            expect(mocks.deleteAccountInvite).toHaveBeenCalledWith(21);
            expect(mocks.deleteAccountInvite).toHaveBeenCalledWith(22);
            expect(await screen.findByText('1 gelöscht, 1 fehlgeschlagen: person22@example.org')).toBeInTheDocument();
            // Table refresh + cleared selection: the deleted row is gone, the failed one stays.
            await waitFor(() => expect(mocks.listAccountInvites.mock.calls.length).toBeGreaterThanOrEqual(2));
            await waitFor(() => expect(screen.queryByText('person21@example.org')).not.toBeInTheDocument());
            expect(screen.getByText('person22@example.org')).toBeInTheDocument();
            expect(screen.queryByText('2 ausgewählt')).not.toBeInTheDocument();
        },
    );

    // Review of #1547: a row deleted on its own must not stay a target of the next bulk action.
    it('drops a row deleted on its own from the bulk selection', { timeout: 90_000 }, async () => {
        let listed = MIXED_INVITES;
        mocks.listAccountInvites.mockImplementation(async () => invitesPage(listed));
        mocks.deleteAccountInvite.mockImplementation(async (id: number) => {
            listed = listed.filter((row) => row.id !== id);
        });
        renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowCheckbox('person21@example.org'));
        await user.click(await rowCheckbox('person22@example.org'));
        expect(await screen.findByText('2 ausgewählt')).toBeInTheDocument();

        const row = within((await screen.findByText('person22@example.org')).closest('tr') as HTMLElement);
        await user.click(row.getByRole('button', { name: 'Einladung löschen' }));
        await user.click(await screen.findByRole('button', { name: 'links.accountInvites.deleteConfirmOk' }));

        await waitFor(() => expect(mocks.deleteAccountInvite).toHaveBeenCalledWith(22));
        expect(await screen.findByText('1 ausgewählt')).toBeInTheDocument();
    });

    it('bulk send uses /send for a never-sent DRAFT and /resend only for an already sent invite', async () => {
        mocks.sendAccountInvite.mockImplementation((id: number) => Promise.resolve(invite(id, 'EMAIL_SENT')));
        mocks.resendAccountInvite.mockImplementation((id: number) => Promise.resolve(invite(id, 'EMAIL_SENT')));
        renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowCheckbox('person21@example.org')); // DRAFT
        await user.click(await rowCheckbox('person22@example.org')); // EMAIL_SENT

        const sendButton = await screen.findByRole('button', { name: '2 ausgewählte senden' });
        await waitFor(() => expect(sendButton).toBeEnabled());
        await user.click(sendButton);

        // A DRAFT has never been mailed, so /resend would SUPERSEDE it: the row
        // dies as "Ersetzt" and a replacement invite id appears. Only /send is
        // the first delivery of a draft.
        await waitFor(() => expect(mocks.sendAccountInvite).toHaveBeenCalledTimes(1));
        expect(mocks.sendAccountInvite).toHaveBeenCalledWith(21, {
            acceptBaseUrl: 'https://admin.example/account-invite',
            templateId: 7,
        });
        expect(mocks.resendAccountInvite).toHaveBeenCalledTimes(1);
        expect(mocks.resendAccountInvite).toHaveBeenCalledWith(22, {
            acceptBaseUrl: 'https://admin.example/account-invite',
            templateId: 7,
        });
        expect(mocks.createAccountInvite).not.toHaveBeenCalled();
        expect(await screen.findByText('2 Einladungen gesendet')).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByText('2 ausgewählt')).not.toBeInTheDocument());
        // Back in single-create mode once nothing is selected.
        expect(await screen.findByRole('button', { name: 'Anlegen & einladen' })).toBeInTheDocument();
    });
    // A3 / B3 / B4: the counter is the ONLY send affordance in multi-select, so
    // a dead one has to look dead. Tonal is reserved for "this can fire now".
    it('renders the multi-select counter outlined + disabled and names why it cannot send', async () => {
        mocks.listInviteEmailTemplates.mockResolvedValue([TEMPLATE, { ...TEMPLATE, id: 8, name: 'Zweite Vorlage' }]);
        renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowCheckbox('person21@example.org'));

        const counter = await screen.findByRole('button', { name: '1 ausgewählte senden' });
        const wrapper = counter.closest(`.${splitButtonStyles.splitButton}`) as HTMLElement;
        expect(counter).toBeDisabled();
        expect(wrapper).toHaveClass(splitButtonStyles.outlined);
        expect(wrapper).not.toHaveClass(splitButtonStyles.tonal);
        expect(await screen.findByText('Bitte zuerst eine E-Mail-Vorlage auswählen.')).toBeInTheDocument();
        expect(counter).toHaveAccessibleDescription('Bitte zuerst eine E-Mail-Vorlage auswählen.');
    });

    it('turns the counter tonal once a template is chosen and it can actually send', async () => {
        renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowCheckbox('person21@example.org'));

        const counter = await screen.findByRole('button', { name: '1 ausgewählte senden' });
        const wrapper = counter.closest(`.${splitButtonStyles.splitButton}`) as HTMLElement;
        await waitFor(() => expect(counter).toBeEnabled());
        expect(wrapper).toHaveClass(splitButtonStyles.tonal);
        expect(wrapper).not.toHaveClass(splitButtonStyles.outlined);
    });

    // B5: the send-mode menu ("Direkt Versenden" / "Empfänger nur anlegen")
    // only applies to the single-create flow, so its chevron is dead weight on
    // the selection counter.
    it('drops the send-mode chevron in multi-select and keeps the clear-selection one', async () => {
        renderCounsellorTab();
        const user = userEvent.setup();

        expect(await screen.findByRole('button', { name: 'Sendeoptionen' })).toBeInTheDocument();

        await user.click(await rowCheckbox('person21@example.org'));

        await screen.findByRole('button', { name: '1 ausgewählte senden' });
        expect(screen.queryByRole('button', { name: 'Sendeoptionen' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Auswahl aufheben' })).toBeInTheDocument();
    });
    it('sends the toolbar query and displays the matching server page', async () => {
        const karla = {
            ...invite(31, 'EMAIL_SENT', 'karla.fischer@example.org'),
            firstName: 'Karla',
            lastName: 'Fischer',
        };
        const ronny = { ...invite(32, 'EMAIL_SENT', 'ronny.bauer@example.org'), firstName: 'Ronny', lastName: 'Bauer' };
        serverSearchReplies([karla, ronny], { fisch: [karla] });
        renderCounsellorTab();
        const user = userEvent.setup();

        await screen.findByText(karla.recipientEmail);
        await user.type(await screen.findByRole('searchbox', { name: 'Einladungen durchsuchen' }), 'fisch');

        await waitFor(() =>
            expect(mocks.listAccountInvites).toHaveBeenLastCalledWith(
                expect.objectContaining({ query: 'fisch', page: 0 }),
            ),
        );
        expect(await screen.findByText('Karla Fischer')).toBeInTheDocument();
        expect(screen.queryByText(ronny.recipientEmail)).not.toBeInTheDocument();
    });

    it('clears the bulk selection when the search scope changes', async () => {
        serverSearchReplies(MIXED_INVITES, { 'person21@': [MIXED_INVITES[0]] });
        renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowCheckbox('person21@example.org'));
        await user.click(await rowCheckbox('person22@example.org'));
        expect(await screen.findByText('2 ausgewählt')).toBeInTheDocument();
        await user.type(await screen.findByRole('searchbox', { name: 'Einladungen durchsuchen' }), 'person21@');

        expect(await rowCheckbox('person21@example.org')).not.toBeChecked();
        await waitFor(() =>
            expect(mocks.listAccountInvites).toHaveBeenLastCalledWith(expect.objectContaining({ query: 'person21@' })),
        );
        expect(await screen.findByText('person21@example.org')).toBeInTheDocument();
        expect(screen.queryByText('person22@example.org')).not.toBeInTheDocument();
        expect(screen.queryByText(/ausgewählt$/)).not.toBeInTheDocument();
    });

    it('empties the bulk selection when the search hides every selected row', async () => {
        serverSearchReplies(MIXED_INVITES, {});
        renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowCheckbox('person21@example.org'));
        expect(await screen.findByText('1 ausgewählt')).toBeInTheDocument();

        await user.type(
            await screen.findByRole('searchbox', { name: 'Einladungen durchsuchen' }),
            'kein-treffer-fuer-diese-abfrage',
        );

        await waitFor(() => expect(screen.queryByText('person21@example.org')).not.toBeInTheDocument());
        // The counter is gone, so the send control is back in single-create mode
        // and "Ausgewählte löschen" is disabled again.
        await waitFor(() => expect(screen.queryByText(/ausgewählt$/)).not.toBeInTheDocument());
        await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
        expect(await screen.findByRole('menuitem', { name: /Ausgewählte löschen/ })).toHaveAttribute(
            'aria-disabled',
            'true',
        );
    });

    it.each(['amina.yildiz@example.org', 'Amina', 'Yildiz', '42'])(
        'passes the invitation query %s to the server unchanged',
        async (term) => {
            mocks.searchTenantData.mockResolvedValue({ data: [], total: 0 });
            const amina = {
                ...invite(41, 'EMAIL_SENT', 'amina.yildiz@example.org'),
                targetRole: 'TENANT_ADMIN',
                firstName: 'Amina',
                lastName: 'Yildiz',
                tenantId: 42,
            };
            const bruno = {
                ...invite(51, 'EMAIL_SENT', 'bruno.schmidt@example.org'),
                targetRole: 'TENANT_ADMIN',
                firstName: 'Bruno',
                lastName: 'Schmidt',
                tenantId: 99,
            };
            const terms = ['amina.yildiz@example.org', 'Amina', 'Yildiz', '42'];
            serverSearchReplies([amina, bruno], Object.fromEntries(terms.map((queryTerm) => [queryTerm, [amina]])));
            renderTenantTab();
            const user = userEvent.setup();
            await screen.findByText(amina.recipientEmail);
            const search = await screen.findByRole('searchbox', { name: 'Einladungen durchsuchen' });

            await user.type(search, term);
            await waitFor(() =>
                expect(mocks.listAccountInvites).toHaveBeenLastCalledWith(
                    expect.objectContaining({ query: term, tab: 'TENANT', page: 0 }),
                ),
            );
            expect(await screen.findByText('Amina Yildiz')).toBeInTheDocument();
            expect(screen.queryByText(bruno.recipientEmail)).not.toBeInTheDocument();
            await user.clear(search);
            expect(await screen.findByText(bruno.recipientEmail)).toBeInTheDocument();
        },
    );

    it('shows the filtered-empty state for an empty server result', async () => {
        mocks.searchTenantData.mockResolvedValue({ data: [], total: 0 });
        const amina = { ...invite(41, 'EMAIL_SENT', 'amina.yildiz@example.org'), targetRole: 'TENANT_ADMIN' };
        serverSearchReplies([amina], {});
        renderTenantTab();
        const user = userEvent.setup();

        await screen.findByText(amina.recipientEmail);
        await user.type(
            await screen.findByRole('searchbox', { name: 'Einladungen durchsuchen' }),
            'kein-solcher-treffer',
        );
        await waitFor(() =>
            expect(mocks.listAccountInvites).toHaveBeenLastCalledWith(
                expect.objectContaining({ query: 'kein-solcher-treffer' }),
            ),
        );
        expect(await screen.findByText('Keine Einladungen für diesen Filter.')).toBeInTheDocument();
        expect(screen.queryByText(amina.recipientEmail)).not.toBeInTheDocument();
    });

    // B6: Frank saw a DRAFT row appear checked "without having selected it".
    // Reproduced two ways — a status/bucket FILTER CHIP hiding the row, and
    // the SEARCH box hiding it — both leaving the selection un-pruned so the
    // row comes back still checked with no click on its own checkbox either
    // time. The chip/tile variant is already covered by open PR #766 ("guard
    // stale invite loads and prune selection on filter change"); this file
    // covers the search variant that PR predates and does not reach.
    it('does not resurrect a stale selection when the search hides then reshows the row', async () => {
        serverSearchReplies(MIXED_INVITES, {});
        renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowCheckbox('person21@example.org')); // DRAFT
        expect(await screen.findByText('1 ausgewählt')).toBeInTheDocument();

        const search = await screen.findByRole('searchbox', { name: 'Einladungen durchsuchen' });
        await user.type(search, 'kein-treffer-fuer-diese-abfrage');
        await waitFor(() => expect(screen.queryByText('person21@example.org')).not.toBeInTheDocument());
        expect(screen.queryByText('1 ausgewählt')).not.toBeInTheDocument();

        // Clearing the search brings person21 back — it must NOT be pre-checked.
        await user.clear(search);
        expect(await rowCheckbox('person21@example.org')).not.toBeChecked();
        expect(screen.queryByText('1 ausgewählt')).not.toBeInTheDocument();
    });
});

/*
 * 403 role surfacing beyond create (UserService#1006): resend and both bulk-send
 * delivery verbs (/send for DRAFT, /resend for EMAIL_SENT) must explain a role
 * rejection — preferring the backend's own message, falling back to the
 * role-appropriate translated hint — instead of the generic failure texts.
 */
describe('403 role surfacing on resend and bulk send (UserService#1006)', () => {
    const forbiddenWithMessage = () =>
        new Response(JSON.stringify({ message: 'Only platform admins can create administrative accounts' }), {
            status: 403,
        });

    beforeEach(() => {
        vi.clearAllMocks();
        window.localStorage.clear();
        mocks.parseUserAuthInfo.mockReturnValue({});
        mocks.listInviteEmailTemplates.mockResolvedValue([TEMPLATE]);
        mocks.listAccountInvites.mockResolvedValue(invitesPage(MIXED_INVITES));
        mocks.searchTenantData.mockResolvedValue({ data: [], total: 0 });
    });

    const rowResendButton = async (email: string) => {
        const row = (await screen.findByText(email)).closest('tr') as HTMLElement;
        return within(row).getByRole('button', { name: 'Erinnerung erneut senden' });
    };

    it('explains a resend 403 in translated words, not the backend message', { timeout: 90_000 }, async () => {
        mocks.resendAccountInvite.mockRejectedValue(forbiddenWithMessage());
        await renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowResendButton('person22@example.org'));

        expect(
            await screen.findByText('Ihre Rolle ist nicht berechtigt, Berater:innen einzuladen.'),
        ).toBeInTheDocument();
        expect(screen.queryByText('Only platform admins can create administrative accounts')).not.toBeInTheDocument();
        expect(screen.queryByText('Die Einladung konnte nicht erneut gesendet werden.')).not.toBeInTheDocument();
    });

    it('falls back to the counsellor wording on a bodyless resend 403', { timeout: 90_000 }, async () => {
        mocks.resendAccountInvite.mockRejectedValue(new Response(null, { status: 403 }));
        await renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowResendButton('person22@example.org'));

        expect(
            await screen.findByText('Ihre Rolle ist nicht berechtigt, Berater:innen einzuladen.'),
        ).toBeInTheDocument();
        expect(screen.queryByText('Die Einladung konnte nicht erneut gesendet werden.')).not.toBeInTheDocument();
    });

    it('keeps the generic resend-failed toast for non-403 failures', { timeout: 90_000 }, async () => {
        mocks.resendAccountInvite.mockRejectedValue(new Error('network down'));
        await renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowResendButton('person22@example.org'));

        expect(await screen.findByText('Die Einladung konnte nicht erneut gesendet werden.')).toBeInTheDocument();
    });

    it('keeps going after a 403 — one toast, every selected row still tried', { timeout: 90_000 }, async () => {
        mocks.sendAccountInvite.mockRejectedValue(forbiddenWithMessage());
        mocks.resendAccountInvite.mockRejectedValue(forbiddenWithMessage());
        await renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowCheckbox('person21@example.org')); // DRAFT -> /send
        await user.click(await rowCheckbox('person22@example.org')); // EMAIL_SENT -> /resend

        const sendButton = await screen.findByRole('button', { name: '2 ausgewählte senden' });
        await waitFor(() => expect(sendButton).toBeEnabled());
        await user.click(sendButton);

        // A 403 is that invite's own (its unit may be foreign), so the next row still goes out.
        await waitFor(() => expect(mocks.resendAccountInvite).toHaveBeenCalledTimes(1));
        expect(mocks.sendAccountInvite).toHaveBeenCalledTimes(1);
        const roleToasts = await screen.findAllByText('Ihre Rolle ist nicht berechtigt, Berater:innen einzuladen.');
        expect(roleToasts).toHaveLength(1);
        // The count summary stays — the cause toast comes ON TOP of it.
        expect(
            await screen.findByText('0 gesendet, 2 fehlgeschlagen: person21@example.org, person22@example.org'),
        ).toBeInTheDocument();
    });

    it('fails only the row with the 403 and delivers the rows after it', { timeout: 90_000 }, async () => {
        mocks.listAccountInvites.mockResolvedValue(
            invitesPage([invite(21, 'DRAFT'), invite(22, 'EMAIL_SENT'), invite(25, 'EMAIL_SENT')]),
        );
        mocks.sendAccountInvite.mockImplementation((id: number) => Promise.resolve(invite(id, 'EMAIL_SENT')));
        mocks.resendAccountInvite.mockImplementation((id: number) =>
            id === 22 ? Promise.reject(forbiddenWithMessage()) : Promise.resolve(invite(id, 'EMAIL_SENT')),
        );
        await renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowCheckbox('person21@example.org')); // DRAFT -> /send, succeeds
        await user.click(await rowCheckbox('person22@example.org')); // EMAIL_SENT -> /resend, 403
        await user.click(await rowCheckbox('person25@example.org')); // EMAIL_SENT -> /resend, succeeds

        const sendButton = await screen.findByRole('button', { name: '3 ausgewählte senden' });
        await waitFor(() => expect(sendButton).toBeEnabled());
        await user.click(sendButton);

        await waitFor(() => expect(mocks.resendAccountInvite).toHaveBeenCalledTimes(2));
        expect(mocks.sendAccountInvite).toHaveBeenCalledWith(21, expect.anything());
        expect(mocks.resendAccountInvite).toHaveBeenCalledWith(25, expect.anything());
        expect(await screen.findByText('2 gesendet, 1 fehlgeschlagen: person22@example.org')).toBeInTheDocument();
    });

    it(
        'falls back to the Träger-admin wording for a bodyless bulk-send 403 on the tenant tab',
        { timeout: 90_000 },
        async () => {
            mocks.sendAccountInvite.mockRejectedValue(new Response(null, { status: 403 }));
            mocks.resendAccountInvite.mockRejectedValue(new Response(null, { status: 403 }));
            // The Träger tab lists only the invites that found a Träger.
            mocks.listAccountInvites.mockResolvedValue(
                invitesPage(MIXED_INVITES.map((row) => ({ ...row, targetRole: 'TENANT_ADMIN' }))),
            );
            await renderTenantTab();
            const user = userEvent.setup();

            await user.click(await rowCheckbox('person21@example.org')); // DRAFT -> /send
            await user.click(await rowCheckbox('person22@example.org')); // EMAIL_SENT -> /resend

            const sendButton = await screen.findByRole('button', { name: '2 ausgewählte senden' });
            await waitFor(() => expect(sendButton).toBeEnabled());
            await user.click(sendButton);

            expect(
                await screen.findByText('Nur Plattform-Administratoren können Träger-Admins einladen.'),
            ).toBeInTheDocument();
            await waitFor(() => expect(mocks.resendAccountInvite).toHaveBeenCalledTimes(1));
            expect(mocks.sendAccountInvite).toHaveBeenCalledTimes(1);
        },
    );
});

/*
 * UserService#1160: SMTP is a PLATFORM-wide setting, so a 502 on the first row
 * condemns every remaining one. Firing one doomed
 * request per selected row helps nobody and risks a partial mail burst.
 */
describe('SMTP delivery failures on resend and bulk send (UserService#1160)', () => {
    const smtp502 = (detail = 'SMTP_CREDENTIALS_MISSING') =>
        new Response(JSON.stringify({ reason: 'SMTP_SEND_FAILED', detail }), {
            status: 502,
            headers: { 'Content-Type': 'application/json' },
        });

    const CREDENTIALS_MISSING =
        'E-Mail-Versand nicht konfiguriert: SMTP-Zugangsdaten fehlen. Bitte Plattform-Admin kontaktieren.';

    beforeEach(() => {
        vi.clearAllMocks();
        window.localStorage.clear();
        mocks.parseUserAuthInfo.mockReturnValue({});
        mocks.listInviteEmailTemplates.mockResolvedValue([TEMPLATE]);
        mocks.listAccountInvites.mockResolvedValue(invitesPage(MIXED_INVITES));
        mocks.searchTenantData.mockResolvedValue({ data: [], total: 0 });
    });

    const rowResendButton = async (email: string) => {
        const row = (await screen.findByText(email)).closest('tr') as HTMLElement;
        return within(row).getByRole('button', { name: 'Erinnerung erneut senden' });
    };

    it('explains a single resend 502 instead of the generic failure', { timeout: 90_000 }, async () => {
        mocks.resendAccountInvite.mockRejectedValue(smtp502());
        await renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowResendButton('person22@example.org'));

        expect(await screen.findByText(CREDENTIALS_MISSING)).toBeInTheDocument();
        expect(screen.queryByText('Die Einladung konnte nicht erneut gesendet werden.')).not.toBeInTheDocument();
    });

    it('stops after the first 502 — one cause toast on top of the count summary', { timeout: 90_000 }, async () => {
        mocks.sendAccountInvite.mockRejectedValue(smtp502());
        mocks.resendAccountInvite.mockRejectedValue(smtp502());
        await renderCounsellorTab();
        const user = userEvent.setup();

        await user.click(await rowCheckbox('person21@example.org')); // DRAFT -> /send
        await user.click(await rowCheckbox('person22@example.org')); // EMAIL_SENT -> /resend

        const sendButton = await screen.findByRole('button', { name: '2 ausgewählte senden' });
        await waitFor(() => expect(sendButton).toBeEnabled());
        await user.click(sendButton);

        await waitFor(() => expect(mocks.sendAccountInvite).toHaveBeenCalledTimes(1));
        expect(mocks.resendAccountInvite).not.toHaveBeenCalled();
        expect(await screen.findAllByText(CREDENTIALS_MISSING)).toHaveLength(1);
        expect(
            await screen.findByText('0 gesendet, 2 fehlgeschlagen: person21@example.org, person22@example.org'),
        ).toBeInTheDocument();
    });
});

// The setup purpose is server-declared. Both the real selection toolbar and the
// hook must preserve ordinary invite guards while sending canonical setup mail.
describe('AccountInvitesTab bulk existing-account setup reminders (#1058)', () => {
    const setupInvite = (id: number, status: string) => ({
        ...invite(id, status),
        onboardingPurpose: 'EXISTING_ACCOUNT_SETUP',
        provisionedUserId: `existing-identity-${id}`,
        provisioningStatus: 'PENDING',
    });

    beforeEach(() => {
        vi.clearAllMocks();
        window.localStorage.clear();
        mocks.parseUserAuthInfo.mockReturnValue({});
        mocks.listInviteEmailTemplates.mockResolvedValue([]);
        mocks.sendAccountInvite.mockImplementation(async (id: number) => invite(id, 'EMAIL_SENT'));
        mocks.resendAccountInvite.mockImplementation(async (id: number) => invite(id, 'EMAIL_SENT'));
    });

    it('enables setup-only bulk reminders without templates and resends even a DRAFT setup row', async () => {
        const rows = [setupInvite(31, 'DRAFT'), setupInvite(32, 'EMAIL_SENT')];
        mocks.listAccountInvites.mockResolvedValue(invitesPage(rows));
        renderCounsellorTab();
        const user = userEvent.setup();
        await user.click(await rowCheckbox('person31@example.org'));
        await user.click(await rowCheckbox('person32@example.org'));

        const send = await screen.findByRole('button', { name: '2 ausgewählte senden' });
        expect(send).toBeEnabled();
        expect(send).not.toHaveAccessibleDescription('Bitte zuerst eine E-Mail-Vorlage auswählen.');
        await user.click(send);

        await waitFor(() => expect(mocks.resendAccountInvite).toHaveBeenCalledTimes(2));
        expect(mocks.resendAccountInvite).toHaveBeenNthCalledWith(1, 31, undefined);
        expect(mocks.resendAccountInvite).toHaveBeenNthCalledWith(2, 32, undefined);
        expect(mocks.sendAccountInvite).not.toHaveBeenCalled();
        await waitFor(() => expect(mocks.listAccountInvites).toHaveBeenCalledTimes(2));
        expect(await screen.findByRole('button', { name: 'Anlegen & einladen' })).toBeInTheDocument();
    });

    it.each([undefined, 'INVITE', 'FUTURE_PURPOSE'])(
        'keeps a mixed batch blocked without a template for purpose %s',
        async (purpose) => {
            mocks.listAccountInvites.mockResolvedValue(
                invitesPage([setupInvite(31, 'EMAIL_SENT'), { ...invite(33, 'DRAFT'), onboardingPurpose: purpose }]),
            );
            renderCounsellorTab();
            const user = userEvent.setup();
            await user.click(await rowCheckbox('person31@example.org'));
            await user.click(await rowCheckbox('person33@example.org'));

            const send = await screen.findByRole('button', { name: '2 ausgewählte senden' });
            expect(send).toBeDisabled();
            expect(send).toHaveAccessibleDescription('Bitte zuerst eine E-Mail-Vorlage auswählen.');
            await user.click(send);
            expect(mocks.sendAccountInvite).not.toHaveBeenCalled();
            expect(mocks.resendAccountInvite).not.toHaveBeenCalled();
        },
    );

    it('uses canonical setup resend and preserves ordinary DRAFT/send and sent/resend payloads in a mixed batch', async () => {
        mocks.listInviteEmailTemplates.mockResolvedValue([TEMPLATE]);
        mocks.listAccountInvites.mockResolvedValue(
            invitesPage([
                setupInvite(31, 'DRAFT'),
                invite(33, 'DRAFT'),
                { ...invite(34, 'EMAIL_SENT'), onboardingPurpose: 'FUTURE_PURPOSE' },
            ]),
        );
        renderCounsellorTab();
        const user = userEvent.setup();
        await user.click(await rowCheckbox('person31@example.org'));
        await user.click(await rowCheckbox('person33@example.org'));
        await user.click(await rowCheckbox('person34@example.org'));
        const send = await screen.findByRole('button', { name: '3 ausgewählte senden' });
        await waitFor(() => expect(send).toBeEnabled());
        await user.click(send);

        await waitFor(() => expect(mocks.resendAccountInvite).toHaveBeenCalledTimes(2));
        expect(mocks.resendAccountInvite).toHaveBeenNthCalledWith(1, 31, undefined);
        expect(mocks.sendAccountInvite).toHaveBeenCalledWith(33, {
            acceptBaseUrl: 'https://admin.example/account-invite',
            templateId: TEMPLATE.id,
        });
        expect(mocks.resendAccountInvite).toHaveBeenNthCalledWith(2, 34, {
            acceptBaseUrl: 'https://admin.example/account-invite',
            templateId: TEMPLATE.id,
        });
        await waitFor(() => expect(mocks.listAccountInvites).toHaveBeenCalledTimes(2));
    });

    it('keeps only a failed setup reminder selected after list refresh', async () => {
        const rows = [setupInvite(31, 'DRAFT'), setupInvite(32, 'EMAIL_SENT')];
        mocks.listAccountInvites.mockResolvedValue(invitesPage(rows));
        mocks.resendAccountInvite.mockImplementation(async (id: number) => {
            if (id === 31) throw new Error('fixture delivery failure');
            return setupInvite(id, 'EMAIL_SENT');
        });
        renderCounsellorTab();
        const user = userEvent.setup();
        await user.click(await rowCheckbox('person31@example.org'));
        await user.click(await rowCheckbox('person32@example.org'));
        const send = await screen.findByRole('button', { name: '2 ausgewählte senden' });
        expect(send).toBeEnabled();
        await user.click(send);

        await waitFor(() => expect(mocks.listAccountInvites).toHaveBeenCalledTimes(2));
        expect(await rowCheckbox('person31@example.org')).toBeChecked();
        expect(await rowCheckbox('person32@example.org')).not.toBeChecked();
        expect(screen.getByRole('button', { name: '1 ausgewählte senden' })).toBeEnabled();
    });
});
