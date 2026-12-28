import React from 'react';
// antd's static message API is a silent no-op under React 19 without this patch
// (the app imports it in src/index.tsx; tests asserting on message text need it too).
import '@ant-design/v5-patch-for-react-19';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { act, configure, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SnackbarHost } from '../../components/Snackbar';
import splitButtonStyles from '../../components/GlobalSearch/splitButton.module.scss';
// Imported statically, NOT with `await import(...)` inside a test: every `vi.mock`
// below is hoisted above this line, so the mocks still apply, while a dynamic
// import would bill the transform + evaluation of this tab's module graph
// (~12.5s idle, 15.4s under a 4-worker run) to whichever test happens to load it
// first. That is what timed out AccountInvitesTab.test.tsx on CI.
import { TenantInvitesTab } from './AccountInvitesTab';
import { clearSessionTokens, setSessionTokens } from '../../api/auth/tokenSessionStore';
import { inviteTemplateRecentsKey } from './inviteTemplateRecents';

// CI runners are heavily contended; the 1s default for findBy*/waitFor flakes there.
configure({ asyncUtilTimeout: 10_000 });

// antd's Dropdown (split-button menus) queries matchMedia, which jsdom does not implement.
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

const t = (key: string, fallback?: string) => fallback ?? key;

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t }),
}));

vi.mock('../../components/ListingTable', () => ({
    ListingTable: () => <div data-testid="listing-table" />,
    listingTableStyles: new Proxy({}, { get: () => undefined }),
}));

// The dialog itself has its own test file; here only the opened view (and its
// create-from source, #746) matters.
vi.mock('./EmailTemplatesDialog', () => ({
    EmailTemplatesDialog: ({
        initialView,
        initialTemplateId,
        onClose,
    }: {
        initialView?: string;
        initialTemplateId?: number;
        onClose: () => void;
    }) => (
        <div data-testid="templates-dialog">
            {initialView}
            {initialTemplateId != null ? `:${initialTemplateId}` : ''}
            <button type="button" onClick={onClose}>
                Close template dialog
            </button>
        </div>
    ),
}));

// The Träger tab is the platform operator's view.
vi.mock('../../hooks/useUserRoles.hook', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../hooks/useUserRoles.hook')>();
    return { useUserRoles: () => ({ ...actual.useUserRoles(), isSuperAdmin: true, hasRole: () => true }) };
});

const mocks = vi.hoisted(() => ({
    listAccountInvites: vi.fn(),
    createAccountInvite: vi.fn(),
    resendAccountInvite: vi.fn(),
    revokeAccountInvite: vi.fn(),
    listInviteEmailTemplates: vi.fn(),
    searchTenantData: vi.fn(),
    parseUserAuthInfo: vi.fn(),
    tenantIdAllocationClient: {
        checkIdAvailability: vi.fn(),
        nextFreeId: vi.fn(),
    },
    agencyIdAllocationClient: {
        checkIdAvailability: vi.fn(),
        nextFreeId: vi.fn(),
    },
}));

vi.mock('../../api/idAllocation/idAllocation', () => ({
    tenantIdAllocationClient: mocks.tenantIdAllocationClient,
    agencyIdAllocationClient: mocks.agencyIdAllocationClient,
}));

vi.mock('../../api/accountInvites/dpaConfirmations', () => ({
    listDpaConfirmations: vi.fn().mockResolvedValue([]),
}));
vi.mock('../../api/accountInvites/accountInvites', () => ({
    accountInviteAcceptBaseUrl: 'https://admin.example/account-invite',
    acceptBaseUrlForRole: () => 'https://admin.example/account-invite',
    listAccountInvites: mocks.listAccountInvites,
    createAccountInvite: mocks.createAccountInvite,
    resendAccountInvite: mocks.resendAccountInvite,
    revokeAccountInvite: mocks.revokeAccountInvite,
    listInviteEmailTemplates: mocks.listInviteEmailTemplates,
}));

vi.mock('../../api/tenant/searchTenantData', () => ({
    searchTenantData: mocks.searchTenantData,
}));

vi.mock('../../utils/parseUserAuthInfo', () => ({
    parseUserAuthInfo: mocks.parseUserAuthInfo,
}));

import { sendModeStorageKey } from './InviteComposer';

const TEMPLATE = {
    id: 7,
    kind: 'TENANT_INVITE',
    name: 'Standard',
    language: 'de',
    subject: 'S',
    body: 'B',
    active: true,
    systemDefault: true,
    createDate: '2026-07-01T00:00:00Z',
    updateDate: null,
};

const emptyInvitesPage = {
    content: [],
    totalElements: 0,
    totalPages: 1,
    page: 0,
    size: 20,
};

const renderTenantTab = () => render(<TenantInvitesTab />);

const findSendButton = (name: string) => screen.findByRole('button', { name });

describe('InviteComposer (via TenantInvitesTab)', () => {
    beforeEach(() => {
        // Feedback is a snackbar: mount the host the app mounts once.
        render(<SnackbarHost />);
        vi.clearAllMocks();
        clearSessionTokens();
        window.localStorage.clear();
        mocks.parseUserAuthInfo.mockReturnValue({});
        mocks.listInviteEmailTemplates.mockResolvedValue([TEMPLATE]);
        mocks.searchTenantData.mockResolvedValue({ data: [], total: 0 });
        mocks.listAccountInvites.mockResolvedValue(emptyInvitesPage);
        mocks.tenantIdAllocationClient.checkIdAvailability.mockResolvedValue({ id: 21, state: 'FREE' });
        mocks.tenantIdAllocationClient.nextFreeId.mockResolvedValue({ id: 21 });
    });

    afterEach(() => clearSessionTokens());

    // The composer row is one row of controls: the template chooser must stand at the
    // same height as the send button beside it. The chooser's own default is the legal
    // editors' 40px pill, which left it visibly a size short here.
    it('keeps browser autofill off the recipient address', async () => {
        await renderTenantTab();

        expect(await screen.findByLabelText('E-Mail')).toHaveAttribute('autocomplete', 'off');
    });

    it("renders the template chooser at the row's medium height, like the send button", async () => {
        await renderTenantTab();

        // A fresh page shows the template split button expanded, not as a pill.
        const templatePill = (await screen.findByRole('button', { name: /Standard/ })).closest(
            `.${splitButtonStyles.splitButton}`,
        ) as HTMLElement;
        const sendPill = (await findSendButton('Anlegen & einladen')).closest(
            `.${splitButtonStyles.splitButton}`,
        ) as HTMLElement;

        expect(templatePill).toHaveClass(splitButtonStyles.medium);
        expect(templatePill).not.toHaveClass(splitButtonStyles.small);
        expect(sendPill).toHaveClass(splitButtonStyles.medium);
    });

    it('keeps the send action outlined + disabled until valid, then flips to primary', async () => {
        renderTenantTab();
        const user = userEvent.setup();

        const sendButton = await findSendButton('Anlegen & einladen');
        const wrapper = sendButton.closest(`.${splitButtonStyles.splitButton}`) as HTMLElement;
        // Template auto-selected and Träger-ID auto-suggested — the empty e-mail
        // alone must keep the action gated and in the outlined (non-primary) look.
        expect(await screen.findByRole('button', { name: /Standard/ })).toBeInTheDocument();
        expect(sendButton).toBeDisabled();
        // `primary` is an alias of the sheet's `filled` variant since #741.
        expect(wrapper).not.toHaveClass(splitButtonStyles.filled);

        await user.type(screen.getByLabelText('E-Mail'), 'neu@example.org');

        await waitFor(() => expect(sendButton).toBeEnabled());
        expect(wrapper).toHaveClass(splitButtonStyles.filled);
    });

    // #1127: "Direkt Versenden" carries the paper plane — outlined while the action
    // is still gated, filled once it can fire. #574 had swapped the plane for the
    // mail glyph, which then appeared twice in the card (the e-mail field has it
    // too). Create-only has its own file glyph now, so the plane no longer reads
    // as "send" for both modes.
    it('carries the paper plane on Direkt Versenden and fills it once the action is live (#1127)', async () => {
        await renderTenantTab();
        const user = userEvent.setup();

        const sendButton = await findSendButton('Anlegen & einladen');
        expect(await screen.findByRole('button', { name: /Standard/ })).toBeInTheDocument();
        expect(sendButton).toBeDisabled();
        expect(screen.getByTestId('composer-send-icon')).toHaveAttribute('data-glyph', 'send');

        await user.type(screen.getByLabelText('E-Mail'), 'neu@example.org');

        await waitFor(() => expect(sendButton).toBeEnabled());
        expect(screen.getByTestId('composer-send-icon')).toHaveAttribute('data-glyph', 'send-filled');
    });

    // Create-only sends no mail, so it must not keep the plane — it takes
    // the same file glyph its own menu entry already carries.
    it('swaps the glyph to file-save in create-only mode (#574)', async () => {
        window.localStorage.setItem(sendModeStorageKey('TENANT_ADMIN'), 'createOnly');

        await renderTenantTab();

        await findSendButton('Empfänger nur anlegen');
        expect(screen.getByTestId('composer-send-icon')).toHaveAttribute('data-glyph', 'file-save');
    });

    it('marks the Direkt Versenden menu entry with the same paper plane (#1127)', async () => {
        await renderTenantTab();
        const user = userEvent.setup();

        await findSendButton('Anlegen & einladen');
        await user.click(screen.getByRole('button', { name: 'Sendeoptionen' }));

        const entry = await screen.findByRole('menuitem', { name: 'Direkt Versenden' });
        expect(entry.querySelector('[data-glyph]')).toHaveAttribute('data-glyph', 'send-filled');
    });

    it('persists the chosen send mode per tab and swaps the main label', async () => {
        const view = renderTenantTab();
        const user = userEvent.setup();

        await findSendButton('Anlegen & einladen');
        await user.click(screen.getByRole('button', { name: 'Sendeoptionen' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Empfänger nur anlegen' }));

        expect(await findSendButton('Empfänger nur anlegen')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Anlegen & einladen' })).not.toBeInTheDocument();
        expect(window.localStorage.getItem(sendModeStorageKey('TENANT_ADMIN'))).toBe('createOnly');

        // Survives a full remount (page reload) via localStorage.
        view.unmount();
        renderTenantTab();
        expect(await findSendButton('Empfänger nur anlegen')).toBeInTheDocument();
    });

    it('posts WITHOUT templateId in create-only mode', async () => {
        window.localStorage.setItem(sendModeStorageKey('TENANT_ADMIN'), 'createOnly');
        mocks.createAccountInvite.mockResolvedValue({ id: 99 });

        renderTenantTab();
        const user = userEvent.setup();

        await user.type(await screen.findByLabelText('E-Mail'), 'neu@example.org');
        const sendButton = await findSendButton('Empfänger nur anlegen');
        await waitFor(() => expect(sendButton).toBeEnabled());
        await user.click(sendButton);

        await waitFor(() => expect(mocks.createAccountInvite).toHaveBeenCalledTimes(1));
        const payload = mocks.createAccountInvite.mock.calls[0][0];
        expect(payload.templateId).toBeUndefined();
        expect(payload.recipientEmail).toBe('neu@example.org');
        expect(await screen.findByText('Recipient created without sending an email')).toBeInTheDocument();
        // Successful submit clears the recipient fields for the next invite.
        expect(screen.getByLabelText('E-Mail')).toHaveValue('');
    });

    it('submits once when send fires twice before the page re-renders', async () => {
        window.localStorage.setItem(sendModeStorageKey('TENANT_ADMIN'), 'createOnly');
        mocks.createAccountInvite.mockReturnValue(new Promise(() => {}));

        renderTenantTab();
        const user = userEvent.setup();

        await user.type(await screen.findByLabelText('E-Mail'), 'neu@example.org');
        const sendButton = await findSendButton('Empfänger nur anlegen');
        await waitFor(() => expect(sendButton).toBeEnabled());
        // Both presses run on the same render, so `submitting` is still false for the second.
        act(() => {
            sendButton.click();
            sendButton.click();
        });

        await waitFor(() => expect(mocks.createAccountInvite).toHaveBeenCalledTimes(1));
    });

    it('starts visibly on Auto and posts allocationMode AUTO without a browser-pinned id (#570)', async () => {
        mocks.createAccountInvite.mockResolvedValue({ id: 99 });

        renderTenantTab();
        const user = userEvent.setup();

        const idInput = await screen.findByRole('combobox', { name: 'Träger' });
        expect(idInput).toHaveValue('Neu');
        expect(screen.queryByText('Die nächste freie ID wird automatisch vergeben.')).not.toBeInTheDocument();

        await user.type(screen.getByLabelText('E-Mail'), 'neu@example.org');
        const sendButton = await findSendButton('Anlegen & einladen');
        await waitFor(() => expect(sendButton).toBeEnabled());
        await user.click(sendButton);

        await waitFor(() => expect(mocks.createAccountInvite).toHaveBeenCalledTimes(1));
        const payload = mocks.createAccountInvite.mock.calls[0][0];
        expect(payload.tenantIdAllocationMode).toBe('AUTO');
        expect(payload.tenantId).toBeUndefined();
        // After a successful submit the field rests on Auto again.
        expect(screen.getByRole('combobox', { name: 'Träger' })).toHaveValue('Neu');
    });

    it('blocks sending on a reserved id and unblocks via the Auto toggle (#570)', async () => {
        mocks.tenantIdAllocationClient.checkIdAvailability.mockResolvedValue({ id: 30, state: 'RESERVED' });

        renderTenantTab();
        const user = userEvent.setup();

        await user.type(await screen.findByLabelText('E-Mail'), 'neu@example.org');
        const sendButton = await findSendButton('Anlegen & einladen');
        await waitFor(() => expect(sendButton).toBeEnabled());

        await user.type(screen.getByRole('combobox', { name: 'Träger' }), '30');
        expect(await screen.findByText('Diese ID ist durch eine offene Einladung reserviert.')).toBeInTheDocument();
        await waitFor(() => expect(sendButton).toBeDisabled());

        // "＋ Neu anlegen" resets the field to Auto.
        await user.click(await screen.findByRole('option', { name: /Neu anlegen/ }));
        expect(screen.getByRole('combobox', { name: 'Träger' })).toHaveValue('Neu');
        await waitFor(() => expect(sendButton).toBeEnabled());
    });

    it('adopts the current next free id on the first arrow click and posts MANUAL (#570)', async () => {
        mocks.createAccountInvite.mockResolvedValue({ id: 99 });

        renderTenantTab();
        const user = userEvent.setup();

        await screen.findByRole('combobox', { name: 'Träger' });
        await user.click(screen.getByRole('button', { name: 'Wert erhöhen' }));

        await waitFor(() => expect(screen.getByRole('combobox', { name: 'Träger' })).toHaveValue('21'));
        expect(mocks.tenantIdAllocationClient.nextFreeId).toHaveBeenCalledWith({ direction: 'up' });
        // A free id is the expected case and says nothing an admin has to act on,
        // so it no longer produces a supporting line at all.
        expect(screen.queryByText('ID {{id}} ist frei.')).not.toBeInTheDocument();

        await user.type(screen.getByLabelText('E-Mail'), 'neu@example.org');
        const sendButton = await findSendButton('Anlegen & einladen');
        await waitFor(() => expect(sendButton).toBeEnabled());
        await user.click(sendButton);

        await waitFor(() => expect(mocks.createAccountInvite).toHaveBeenCalledTimes(1));
        const payload = mocks.createAccountInvite.mock.calls[0][0];
        expect(payload.tenantIdAllocationMode).toBe('MANUAL');
        expect(payload.tenantId).toBe(21);
    });

    it('parses a picked CSV client-side and opens the preview modal (#315)', async () => {
        renderTenantTab();
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: 'Weitere Aktionen' }));
        await screen.findByText('CSV-Datei importieren');

        const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
        await user.upload(
            fileInput,
            new File(['maria@example.org,Maria,Huber\n'], 'invites.csv', { type: 'text/csv' }),
        );

        // The preview modal opened with the one parsed recipient in its batch. The
        // mocked `t` returns raw fallbacks, so the count stays uninterpolated here.
        expect(await screen.findByRole('button', { name: '{{count}} Empfänger anlegen' })).toBeInTheDocument();
        expect(mocks.createAccountInvite).not.toHaveBeenCalled();
    });

    /*
     * #713: Pre-Dev carries TWO active TENANT_INVITE templates, so the tab's
     * "exactly one active template" auto-select never fires and nothing is
     * preselected. That is a genuine precondition — but the composer used to
     * show a silently greyed-out send button with no validation text at all
     * (`.ant-form-item-explain` and `[role="alert"]` both empty). Disable
     * rather than hide, but ALWAYS explain.
     */
    it('names the missing precondition while the send action is disabled (#713)', async () => {
        mocks.listInviteEmailTemplates.mockResolvedValue([TEMPLATE, { ...TEMPLATE, id: 8, name: 'Zweite Vorlage' }]);

        renderTenantTab();
        const user = userEvent.setup();

        const sendButton = await findSendButton('Anlegen & einladen');
        await user.type(screen.getByLabelText('E-Mail'), 'neu@example.org');

        // E-mail is valid and the Träger-ID rests on Auto, yet send stays off:
        // no template is selected because two are active.
        await waitFor(() => expect(sendButton).toBeDisabled());
        const hint = await screen.findByText('Bitte zuerst eine E-Mail-Vorlage auswählen.');
        expect(hint).toBeInTheDocument();
        expect(sendButton).toHaveAccessibleDescription('Bitte zuerst eine E-Mail-Vorlage auswählen.');
    });

    it('opens the templates dialog in list view from the template pill', async () => {
        renderTenantTab();
        const user = userEvent.setup();

        // The main segment of the (expanded) template split button opens the dialog.
        await user.click(await screen.findByRole('button', { name: /Standard/ }));

        expect(await screen.findByTestId('templates-dialog')).toHaveTextContent('list');
    });

    /*
     * #746: the template pill is the module's TemplateSplitButton — the chevron
     * menu switches the active template directly (marked with the check), the
     * main segment still opens the manage/pick dialog.
     */
    it('selects the active template from the pill menu (module split-button semantics, #746)', async () => {
        mocks.listInviteEmailTemplates.mockResolvedValue([TEMPLATE, { ...TEMPLATE, id: 8, name: 'Zweite Vorlage' }]);
        mocks.createAccountInvite.mockResolvedValue({ id: 99 });

        // An earlier explicit choice is available as a shortcut; untouched templates are not.
        setSessionTokens(
            `header.${btoa(JSON.stringify({ sub: 'alice', iss: 'test', exp: 9_999_999_999 }))}.signature`,
            undefined,
        );
        localStorage.setItem(inviteTemplateRecentsKey({ subject: 'alice', issuer: 'test' }, 'TENANT_INVITE'), '[8]');
        renderTenantTab();
        const user = userEvent.setup();
        // Two active templates: nothing preselected, the pill rests on its fallback label.
        expect(await screen.findByRole('button', { name: /Vorlage wählen/ })).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Vorlagenmenü öffnen' }));
        await user.click(await screen.findByRole('menuitem', { name: /^Zweite Vorlage$/ }));

        // Selection is lifted to the tab and the field folds into its pill…
        // (a collapsed field is a button whose title is its value; a leftover menu item is no button)
        await waitFor(() =>
            expect(
                screen.getAllByRole('button', { name: /bearbeiten/ }).map((pill) => pill.getAttribute('title')),
            ).toContain('Zweite Vorlage'),
        );

        // …and the send call uses exactly that template.
        await user.type(screen.getByLabelText('E-Mail'), 'neu@example.org');
        const sendButton = await findSendButton('Anlegen & einladen');
        await waitFor(() => expect(sendButton).toBeEnabled());
        await user.click(sendButton);

        await waitFor(() => expect(mocks.createAccountInvite).toHaveBeenCalledTimes(1));
        expect(mocks.createAccountInvite.mock.calls[0][0].templateId).toBe(8);
    });

    /*
     * P3 (Problem 3): a recipient address that already belongs to a registered
     * user must be refused when the invite is CREATED, not first at redemption —
     * where the invitee had already filled in everything, registered and
     * forwarded the contract before hitting the dead-end page. The backend
     * answers 409 + X-Reason: EMAIL_NOT_AVAILABLE; the composer must show that
     * inline on the e-mail field (not as a global toast) and keep the row
     * filled so the admin only has to correct the address.
     */
    describe('duplicate recipient e-mail (P3)', () => {
        const emailTakenResponse = () =>
            new Response(null, { status: 409, headers: { 'X-Reason': 'EMAIL_NOT_AVAILABLE' } });

        it('blocks "Direkt Versenden" (option A) with an inline field error', async () => {
            mocks.createAccountInvite.mockRejectedValue(emailTakenResponse());

            renderTenantTab();
            const user = userEvent.setup();

            const emailField = await screen.findByLabelText('E-Mail');
            await user.type(emailField, 'taken@example.org');
            const sendButton = await findSendButton('Anlegen & einladen');
            await waitFor(() => expect(sendButton).toBeEnabled());
            await user.click(sendButton);

            // One unified sentence, rendered twice: under the E-Mail field AND
            // as the send hint under the bar.
            expect(
                await screen.findAllByText(
                    'Diese E-Mail-Adresse wird bereits für ein bestehendes Konto oder eine bestehende Einladung verwendet. Bitte eine andere Adresse verwenden.',
                ),
            ).toHaveLength(2);
            // Inline, not a global toast: the generic create-failed toast must not appear.
            expect(screen.queryByText('Einladung konnte nicht angelegt werden.')).not.toBeInTheDocument();
            // The row keeps its values — nothing the admin typed is thrown away.
            expect(screen.getByLabelText('E-Mail')).toHaveValue('taken@example.org');
            // And a second click cannot re-post the same address.
            await waitFor(() => expect(sendButton).toBeDisabled());
        });

        it('blocks "Empfänger nur anlegen" (option B) with the same inline error', async () => {
            window.localStorage.setItem(sendModeStorageKey('TENANT_ADMIN'), 'createOnly');
            mocks.createAccountInvite.mockRejectedValue(emailTakenResponse());

            renderTenantTab();
            const user = userEvent.setup();

            await user.type(await screen.findByLabelText('E-Mail'), 'taken@example.org');
            const sendButton = await findSendButton('Empfänger nur anlegen');
            await waitFor(() => expect(sendButton).toBeEnabled());
            await user.click(sendButton);

            expect(
                await screen.findAllByText(
                    'Diese E-Mail-Adresse wird bereits für ein bestehendes Konto oder eine bestehende Einladung verwendet. Bitte eine andere Adresse verwenden.',
                ),
            ).toHaveLength(2);
            expect(screen.queryByText('Einladung konnte nicht angelegt werden.')).not.toBeInTheDocument();
            expect(mocks.createAccountInvite.mock.calls[0][0].templateId).toBeUndefined();
        });

        it('clears the inline error once a different address is entered', async () => {
            mocks.createAccountInvite.mockRejectedValueOnce(emailTakenResponse());

            renderTenantTab();
            const user = userEvent.setup();

            const emailField = await screen.findByLabelText('E-Mail');
            await user.type(emailField, 'taken@example.org');
            const sendButton = await findSendButton('Anlegen & einladen');
            await waitFor(() => expect(sendButton).toBeEnabled());
            await user.click(sendButton);
            await screen.findAllByText(
                'Diese E-Mail-Adresse wird bereits für ein bestehendes Konto oder eine bestehende Einladung verwendet. Bitte eine andere Adresse verwenden.',
            );

            await user.clear(emailField);
            await user.type(emailField, 'frei@example.org');

            await waitFor(() =>
                expect(
                    screen.queryAllByText(
                        'Diese E-Mail-Adresse wird bereits für ein bestehendes Konto oder eine bestehende Einladung verwendet. Bitte eine andere Adresse verwenden.',
                    ),
                ).toHaveLength(0),
            );
            await waitFor(() => expect(sendButton).toBeEnabled());
        });

        it('re-raises the field error from the client-side pre-check when the taken address is typed again', async () => {
            mocks.createAccountInvite.mockRejectedValueOnce(emailTakenResponse());

            await renderTenantTab();
            const user = userEvent.setup();

            const emailField = await screen.findByLabelText('E-Mail');
            await user.type(emailField, 'taken@example.org');
            const sendButton = await findSendButton('Anlegen & einladen');
            await waitFor(() => expect(sendButton).toBeEnabled());
            await user.click(sendButton);
            await screen.findAllByText(
                'Diese E-Mail-Adresse wird bereits für ein bestehendes Konto oder eine bestehende Einladung verwendet. Bitte eine andere Adresse verwenden.',
            );

            // Correct it away, then type the SAME refused address again.
            await user.clear(emailField);
            await user.type(emailField, 'frei@example.org');
            await waitFor(() =>
                expect(
                    screen.queryAllByText(
                        'Diese E-Mail-Adresse wird bereits für ein bestehendes Konto oder eine bestehende Einladung verwendet. Bitte eine andere Adresse verwenden.',
                    ),
                ).toHaveLength(0),
            );
            await user.clear(emailField);
            await user.type(emailField, 'taken@example.org');

            // The pre-check alone (no new server call) blocks the send and puts the
            // actionable explanation back under the field AND under the bar.
            expect(
                await screen.findAllByText(
                    'Diese E-Mail-Adresse wird bereits für ein bestehendes Konto oder eine bestehende Einladung verwendet. Bitte eine andere Adresse verwenden.',
                ),
            ).toHaveLength(2);
            await waitFor(() => expect(sendButton).toBeDisabled());
            expect(mocks.createAccountInvite).toHaveBeenCalledTimes(1);
        });

        it('still shows the tenant-ID message for a 409 without that reason', async () => {
            mocks.createAccountInvite.mockRejectedValue(new Response(null, { status: 409 }));

            renderTenantTab();
            const user = userEvent.setup();

            await user.type(await screen.findByLabelText('E-Mail'), 'neu@example.org');
            const sendButton = await findSendButton('Anlegen & einladen');
            await waitFor(() => expect(sendButton).toBeEnabled());
            await user.click(sendButton);

            expect(await screen.findByText('Diese Träger-ID ist bereits vergeben.')).toBeInTheDocument();
            expect(
                screen.queryAllByText(
                    'Diese E-Mail-Adresse wird bereits für ein bestehendes Konto oder eine bestehende Einladung verwendet. Bitte eine andere Adresse verwenden.',
                ),
            ).toHaveLength(0);
        });
    });

    it('opens a blank new template from the invitation toolbar', async () => {
        renderTenantTab();
        const user = userEvent.setup();
        await user.click(await screen.findByRole('button', { name: 'Vorlagenmenü öffnen' }));
        await user.click(await screen.findByRole('menuitem', { name: /^Neue Vorlage$/ }));
        expect(await screen.findByTestId('templates-dialog')).toHaveTextContent('create');
        expect(screen.getByTestId('templates-dialog')).not.toHaveTextContent('create:');
    });

    it('starts blank after closing a create-from dialog', async () => {
        renderTenantTab();
        const user = userEvent.setup();
        await user.click(await screen.findByRole('button', { name: 'Vorlagenmenü öffnen' }));
        await user.click(await screen.findByRole('menuitem', { name: /^Standardvorlage$/ }));
        expect(await screen.findByTestId('templates-dialog')).toHaveTextContent('create:7');
        await user.click(screen.getByRole('button', { name: 'Close template dialog' }));
        await user.click(screen.getByTitle('Standard'));
        await user.click(screen.getByRole('button', { name: 'Vorlagenmenü öffnen' }));
        await user.click(await screen.findByRole('menuitem', { name: /^Neue Vorlage$/ }));
        expect(await screen.findByTestId('templates-dialog')).toHaveTextContent('create');
        expect(screen.getByTestId('templates-dialog')).not.toHaveTextContent('create:');
    });

    it("opens the create view prefilled from the pill menu's standard creation entry", async () => {
        renderTenantTab();
        const user = userEvent.setup();

        await user.click(await screen.findByRole('button', { name: 'Vorlagenmenü öffnen' }));
        await user.click(await screen.findByRole('menuitem', { name: /^Standardvorlage$/ }));

        // The dialog opens straight in create mode with template 7 as the source.
        expect(await screen.findByTestId('templates-dialog')).toHaveTextContent('create:7');
    });
});
