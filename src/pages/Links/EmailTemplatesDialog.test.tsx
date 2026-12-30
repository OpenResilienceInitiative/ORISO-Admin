import React from 'react';
// antd's static message API is a silent no-op under React 19 without this patch
// (the app imports it in src/index.tsx; tests asserting on message text need it too).
import '@ant-design/v5-patch-for-react-19';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SnackbarHost, snackbar } from '../../components/Snackbar';
import { hasRoleFor } from '../../components/Layout/adminNavFixtures';
import { UserRole } from '../../enums/UserRole';

const t = (key: string, fallback?: unknown, values?: Record<string, unknown>) =>
    typeof fallback === 'string' ? fallback.replace(/{{(\w+)}}/g, (match, name) => `${values?.[name] ?? match}`) : key;

vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t }),
}));

vi.mock('../../components/ListingTable', () => ({
    ListingTable: ({ columns = [], dataSource = [], onRow }: any) => (
        <div data-testid="listing-table">
            {dataSource.map((row: any, rowIndex: number) => (
                // Stand-in for antd's <tr>, which carries the same handlers — the a11y
                // rules for real interactive markup do not apply to this test double.
                // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
                <div
                    key={row.id ?? rowIndex}
                    data-testid="template-row"
                    onClick={onRow?.(row)?.onClick}
                    onDoubleClick={onRow?.(row)?.onDoubleClick}
                >
                    {columns.map((column: any, columnIndex: number) => {
                        const value = column.dataIndex ? row[column.dataIndex] : undefined;
                        const cell = column.render ? column.render(value, row, rowIndex) : value;
                        return <div key={column.key ?? column.dataIndex ?? columnIndex}>{cell}</div>;
                    })}
                </div>
            ))}
        </div>
    ),
    listingTableStyles: new Proxy({}, { get: () => undefined }),
}));

const mocks = vi.hoisted(() => ({
    useUserRoles: vi.fn(),
    useTenantsData: vi.fn(),
    listInviteEmailTemplates: vi.fn(),
    createInviteEmailTemplate: vi.fn(),
    updateInviteEmailTemplate: vi.fn(),
    deleteInviteEmailTemplate: vi.fn(),
    previewInviteEmailTemplateContent: vi.fn(),
}));

vi.mock('../../hooks/useUserRoles.hook', () => ({ useUserRoles: mocks.useUserRoles }));
vi.mock('../../hooks/useTenantsData', () => ({ useTenantsData: mocks.useTenantsData }));

vi.mock('../../api/accountInvites/accountInvites', () => ({
    listInviteEmailTemplates: mocks.listInviteEmailTemplates,
    createInviteEmailTemplate: mocks.createInviteEmailTemplate,
    updateInviteEmailTemplate: mocks.updateInviteEmailTemplate,
    deleteInviteEmailTemplate: mocks.deleteInviteEmailTemplate,
    // E2: the editor's preview is rendered by the backend, so every test that
    // mounts the editor now touches this call — omitting it throws for the whole
    // file, not just the preview tests.
    previewInviteEmailTemplateContent: mocks.previewInviteEmailTemplateContent,
}));

// antd's real Select relies on rc-select's virtual-list/portal machinery, which is
// flaky to drive under jsdom (no real layout/scroll). Swap it for a native <select>
// that stays controlled the same way (value/onChange), so the Kind field remains
// fully exercised through selection and submission.
vi.mock('antd', async () => {
    const actual = await vi.importActual<typeof import('antd')>('antd');
    return {
        ...actual,
        Select: ({ options = [], value, onChange, id, disabled }: any) => (
            <select
                id={id}
                disabled={disabled}
                value={value ?? ''}
                onChange={(event) => onChange?.(event.target.value)}
            >
                {!options.some((option: any) => option.value === '') && <option value="" disabled />}
                {options.map((option: any) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        ),
    };
});

// antd's Modal and Dropdown rely on matchMedia, which jsdom does not implement.
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
    })),
});

import { EmailTemplatesDialog } from './EmailTemplatesDialog';

const tenantTemplate = {
    id: 1,
    kind: 'TENANT_INVITE',
    name: 'Default tenant template',
    language: 'de',
    subject: 'Willkommen',
    body: 'Hallo {{firstName}}',
    active: true,
    createDate: '2026-07-01T10:00:00Z',
    updateDate: '2026-07-02T10:00:00Z',
};

const tenantTemplateShort = {
    id: 4,
    kind: 'TENANT_INVITE',
    name: 'Short tenant template',
    language: 'de',
    subject: 'Kurz',
    body: 'Link: {{inviteLink}}',
    active: true,
    createDate: '2026-07-03T10:00:00Z',
    updateDate: null,
};

const counsellorTemplate = {
    id: 2,
    kind: 'COUNSELLOR_INVITE',
    name: 'Default counsellor template',
    language: 'en',
    subject: 'Welcome',
    body: 'Hi {{firstName}}',
    active: false,
    createDate: '2026-07-01T10:00:00Z',
    updateDate: null,
};

/** `hasRole` of a tenant admin: tenant- and agency-admin, never the platform operator. */
const asTenantAdmin = hasRoleFor(UserRole.TenantAdmin, UserRole.AgencyAdmin);

/** The srcDoc of the email-kit preview frame inside the currently open dialog. */
const previewSrcDoc = () =>
    within(screen.getByRole('dialog')).getByTitle('E-Mail-Vorschau').getAttribute('srcdoc') ?? '';

describe('EmailTemplatesDialog', () => {
    // Any spy a test installs (e.g. on window.confirm) is undone here, so a failing
    // assertion cannot leak it into the tests that follow.
    afterEach(() => {
        vi.restoreAllMocks();
    });

    beforeEach(() => {
        // Feedback is a snackbar: mount the host the app mounts once.

        render(<SnackbarHost />);
        mocks.listInviteEmailTemplates.mockReset();
        mocks.createInviteEmailTemplate.mockReset();
        mocks.updateInviteEmailTemplate.mockReset();
        mocks.deleteInviteEmailTemplate.mockReset();
        mocks.useUserRoles.mockReturnValue({ isSuperAdmin: true, tenantId: 0, hasRole: () => true });
        mocks.useTenantsData.mockReturnValue({
            data: { data: [{ id: 40, name: 'Springfield' }], total: 1 },
            isLoading: false,
            isError: false,
        });
        mocks.previewInviteEmailTemplateContent.mockReset();
        mocks.previewInviteEmailTemplateContent.mockResolvedValue({
            templateId: null,
            templateName: null,
            kind: 'TENANT_INVITE',
            language: 'de',
            subject: 'Welcome to ORISO — as sent',
            html: '<!doctype html><html><body>SERVER RENDERED</body></html>',
            plainText: 'SERVER RENDERED',
            sampleAcceptUrl: 'https://admin.example/tenant-onboarding/SAMPLE-PREVIEW-TOKEN',
        });
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) => {
            if (kind === 'TENANT_INVITE') return Promise.resolve([tenantTemplate, tenantTemplateShort]);
            if (kind === 'COUNSELLOR_INVITE') return Promise.resolve([counsellorTemplate]);
            return Promise.resolve([]);
        });
    });

    const renderDialog = (overrides: Partial<React.ComponentProps<typeof EmailTemplatesDialog>> = {}) =>
        render(
            <EmailTemplatesDialog templateKind="TENANT_INVITE" onClose={vi.fn()} onChanged={vi.fn()} {...overrides} />,
        );

    const openCreateForm = async (user: ReturnType<typeof userEvent.setup>) => {
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        await user.click(screen.getByRole('button', { name: 'New template' }));
        return within(screen.getByRole('dialog'));
    };

    it('uses a language select and keeps loading and naming only in the footer', async () => {
        const user = userEvent.setup();
        renderDialog();
        const dialog = await openCreateForm(user);

        expect(dialog.getByLabelText('Language').tagName).toBe('SELECT');
        expect(dialog.getAllByLabelText('Existing templates')).toHaveLength(1);
        expect(dialog.getAllByLabelText('Vorlagenname')).toHaveLength(1);
        expect(dialog.getByLabelText('Existing templates').closest('footer')).not.toBeNull();
        expect(dialog.getByLabelText('Vorlagenname').closest('footer')).not.toBeNull();
        expect(dialog.queryByRole('button', { name: 'Vorlagenmenü öffnen' })).not.toBeInTheDocument();
        expect(dialog.queryByRole('switch', { name: 'Active' })).not.toBeInTheDocument();
    });

    it('deletes an editable template only after confirmation and refreshes the overview', async () => {
        const user = userEvent.setup();
        mocks.deleteInviteEmailTemplate.mockResolvedValue(undefined);
        const onChanged = vi.fn();
        const onDeleted = vi.fn();
        renderDialog({ onChanged, onDeleted });
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        await user.click(within(screen.getAllByTestId('template-row')[0]).getByRole('button', { name: 'Delete' }));
        expect(mocks.deleteInviteEmailTemplate).not.toHaveBeenCalled();
        const dialog = within(screen.getByRole('dialog'));
        await user.click(dialog.getByRole('button', { name: 'Abbrechen' }));
        expect(screen.getAllByTestId('template-row')).toHaveLength(3);
        expect(mocks.deleteInviteEmailTemplate).not.toHaveBeenCalled();

        await user.click(within(screen.getAllByTestId('template-row')[0]).getByRole('button', { name: 'Delete' }));
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) => {
            if (kind === 'TENANT_INVITE') return Promise.resolve([tenantTemplateShort]);
            if (kind === 'COUNSELLOR_INVITE') return Promise.resolve([counsellorTemplate]);
            return Promise.resolve([]);
        });
        await user.click(
            within(screen.getByRole('dialog').querySelector('.ant-modal-footer') as HTMLElement).getByRole('button', {
                name: 'Delete',
            }),
        );
        await waitFor(() => expect(mocks.deleteInviteEmailTemplate).toHaveBeenCalledWith(tenantTemplate.id));
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(2));
        expect(screen.queryByText(tenantTemplate.name)).not.toBeInTheDocument();
        expect(onDeleted).toHaveBeenCalledWith(tenantTemplate.id);
        expect(onChanged).not.toHaveBeenCalled();
    });

    it('announces successful deletion while the catalogue refresh is still pending', async () => {
        const user = userEvent.setup();
        const success = vi.spyOn(snackbar, 'success');
        const onDeleted = vi.fn();
        mocks.deleteInviteEmailTemplate.mockResolvedValue(undefined);
        renderDialog({ onDeleted });
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        let finishRefresh!: (templates: (typeof tenantTemplate)[]) => void;
        const refresh = new Promise<(typeof tenantTemplate)[]>((resolve) => {
            finishRefresh = resolve;
        });
        mocks.listInviteEmailTemplates.mockReturnValue(refresh);
        try {
            await user.click(within(screen.getAllByTestId('template-row')[0]).getByRole('button', { name: 'Delete' }));
            await user.click(
                within(screen.getByRole('dialog').querySelector('.ant-modal-footer') as HTMLElement).getByRole(
                    'button',
                    { name: 'Delete' },
                ),
            );
            await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(tenantTemplate.id));
            await waitFor(() => expect(success).toHaveBeenCalledWith('Template deleted'));
            expect(screen.queryByText(tenantTemplate.name)).not.toBeInTheDocument();
        } finally {
            await act(async () => finishRefresh([]));
        }
    });

    it('retains the translated informal German option for an existing template', async () => {
        const user = userEvent.setup();
        const informalTemplate = { ...tenantTemplate, language: 'de@informal', editable: true };
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(kind === 'TENANT_INVITE' ? [informalTemplate] : []),
        );
        renderDialog();
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        await user.click(screen.getByRole('button', { name: 'Edit' }));
        const language = screen.getByLabelText('Language');
        expect(language).toHaveValue('de@informal');
        expect(within(language).getByRole('option', { name: 'language.options.de@informal' })).toHaveValue(
            'de@informal',
        );
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'cancel' }));
        await user.click(screen.getByRole('button', { name: 'New template' }));
        expect(
            within(screen.getByLabelText('Language')).queryByRole('option', { name: 'language.options.de@informal' }),
        ).not.toBeInTheDocument();
    });

    it('preserves the template and explains failure when deleting fails', async () => {
        const user = userEvent.setup();
        mocks.deleteInviteEmailTemplate.mockRejectedValue(new Error('private server details'));
        renderDialog();
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        await user.click(within(screen.getAllByTestId('template-row')[0]).getByRole('button', { name: 'Delete' }));
        await user.click(
            within(screen.getByRole('dialog').querySelector('.ant-modal-footer') as HTMLElement).getByRole('button', {
                name: 'Delete',
            }),
        );
        expect(await screen.findByText(/Could not delete template/)).toBeInTheDocument();
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abbrechen' }));
        expect(screen.queryByText('private server details')).not.toBeInTheDocument();
        expect(screen.getByText(tenantTemplate.name)).toBeInTheDocument();
        expect(mocks.listInviteEmailTemplates).toHaveBeenCalledTimes(3);
    });

    it.each([
        { systemDefault: true, editable: true },
        { systemDefault: false, editable: false },
    ])('protects system or server-denied rows from deletion: %j', async (protection) => {
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(kind === 'TENANT_INVITE' ? [{ ...tenantTemplate, ...protection }] : []),
        );
        renderDialog();
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
        expect(mocks.deleteInviteEmailTemplate).not.toHaveBeenCalled();
    });

    it.each([
        { systemDefault: true, editable: true, reason: 'System templates cannot be deleted.' },
        {
            systemDefault: false,
            editable: false,
            reason: 'Sie haben keine Berechtigung, diese Vorlage zu ändern',
        },
    ])(
        'explains disabled deletion when keyboard users tab through row actions: %j',
        async ({ reason, ...permission }) => {
            const user = userEvent.setup();
            mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
                Promise.resolve(kind === 'TENANT_INVITE' ? [{ ...tenantTemplate, ...permission }] : []),
            );
            renderDialog();
            const row = await screen.findByTestId('template-row');
            const edit = within(row).getByRole('button', { name: 'Edit' });
            const editTrigger = edit.hasAttribute('disabled')
                ? edit.closest<HTMLElement>('[tabindex="0"]') ?? edit
                : edit;
            act(() => editTrigger.focus());
            await user.tab();

            expect(await screen.findByRole('tooltip')).toHaveTextContent(reason);
            expect(document.activeElement).toHaveAccessibleDescription(reason);
            expect(within(row).getByRole('button', { name: 'Delete' })).toBeDisabled();
            expect(mocks.deleteInviteEmailTemplate).not.toHaveBeenCalled();
            await user.keyboard('{Escape}');
            expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
        },
    );

    it('lists templates of every kind, the opening tab kind first', async () => {
        renderDialog();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        const rows = screen.getAllByTestId('template-row');
        expect(within(rows[0]).getByText('Default tenant template')).toBeInTheDocument();
        expect(within(rows[1]).getByText('Short tenant template')).toBeInTheDocument();
        expect(within(rows[2]).getByText('Default counsellor template')).toBeInTheDocument();
    });

    it('uses a newly saved active template immediately in picker mode', async () => {
        const user = userEvent.setup();
        const onChanged = vi.fn();
        const onSelect = vi.fn();
        const saved = { ...tenantTemplate, id: 99, name: 'Directly usable' };
        mocks.createInviteEmailTemplate.mockResolvedValue(saved);
        renderDialog({ onChanged, onSelect });
        const dialog = await openCreateForm(user);
        await user.type(dialog.getByLabelText('Vorlagenname'), saved.name);
        await user.type(dialog.getByLabelText('Betreff'), 'Welcome');
        await user.type(dialog.getByLabelText('Inhalt'), 'Your invitation');
        await user.click(dialog.getByRole('button', { name: 'save' }));
        await waitFor(() => expect(onSelect).toHaveBeenCalledWith(saved));
        expect(onChanged).toHaveBeenCalledWith(saved);
        expect(mocks.listInviteEmailTemplates).toHaveBeenCalledTimes(3);
    });

    it.each([{ active: false }, { kind: 'COUNSELLOR_INVITE' }])(
        'keeps a newly saved unusable template in the overview: %j',
        async (changes) => {
            const user = userEvent.setup();
            const onSelect = vi.fn();
            mocks.createInviteEmailTemplate.mockResolvedValue({ ...tenantTemplate, id: 99, ...changes });
            renderDialog({ onSelect });
            const dialog = await openCreateForm(user);
            await user.type(dialog.getByLabelText('Vorlagenname'), 'New template');
            await user.type(dialog.getByLabelText('Betreff'), 'Welcome');
            await user.type(dialog.getByLabelText('Inhalt'), 'Your invitation');
            await user.click(dialog.getByRole('button', { name: 'save' }));
            await screen.findByTestId('listing-table');
            expect(onSelect).not.toHaveBeenCalled();
        },
    );

    it('creates a template preset to the opening kind, notifies the opener, and refreshes', async () => {
        const user = userEvent.setup();
        const onChanged = vi.fn();
        const saved = { ...tenantTemplate, id: 3, name: 'New tenant welcome' };
        mocks.createInviteEmailTemplate.mockResolvedValue(saved);
        renderDialog({ onChanged });

        const withinDialog = await openCreateForm(user);

        // Kind is preset to the opening tab's kind — no manual selection needed.
        expect(withinDialog.getByLabelText('Template for')).toHaveValue('TENANT_INVITE');

        await user.type(withinDialog.getByLabelText('Vorlagenname'), 'New tenant welcome');
        await user.type(withinDialog.getByLabelText('Betreff'), 'Hi there');
        // fireEvent.change avoids userEvent's {{/}} key-sequence escaping for literal braces.
        fireEvent.change(withinDialog.getByLabelText('Inhalt'), { target: { value: 'Body {{email}}' } });

        await user.click(withinDialog.getByRole('button', { name: 'save' }));

        await waitFor(() => expect(mocks.createInviteEmailTemplate).toHaveBeenCalledTimes(1));
        expect(mocks.createInviteEmailTemplate).toHaveBeenCalledWith(
            expect.objectContaining({
                name: 'New tenant welcome',
                subject: 'Hi there',
                body: 'Body {{email}}',
                kind: 'TENANT_INVITE',
                active: true,
            }),
        );
        expect(mocks.createInviteEmailTemplate.mock.calls[0][0]).not.toHaveProperty('tenantId');
        expect(onChanged).toHaveBeenCalledWith(saved);

        // Back on the list view, which refetches (3 kinds on mount, 3 more on refresh).
        await waitFor(() => expect(mocks.listInviteEmailTemplates).toHaveBeenCalledTimes(6));
    });

    it('disables save until name, subject and body are filled', async () => {
        const user = userEvent.setup();
        renderDialog();

        const withinDialog = await openCreateForm(user);
        expect(withinDialog.getByRole('button', { name: 'save' })).toBeDisabled();

        await user.type(withinDialog.getByLabelText('Vorlagenname'), 'Name');
        await user.type(withinDialog.getByLabelText('Betreff'), 'Betreff');
        expect(withinDialog.getByRole('button', { name: 'save' })).toBeDisabled();

        fireEvent.change(withinDialog.getByLabelText('Inhalt'), { target: { value: 'Inhalt' } });
        expect(withinDialog.getByRole('button', { name: 'save' })).toBeEnabled();
    });

    /*
     * These three were #751's, asserting the composer's own client-side
     * substitution. E2 removed that substitution — the backend renderer now does
     * it for the preview AND for the sent mail — so they are re-pointed at the
     * new boundary rather than deleted: what the composer hands the renderer, and
     * what it does with the answer.
     */
    it('uses platform design automatically without a design selector or tenant catalogue request', async () => {
        const user = userEvent.setup();
        renderDialog();
        const dialog = await openCreateForm(user);
        expect(dialog.queryByLabelText('Preview in the design of')).not.toBeInTheDocument();
        expect(mocks.useTenantsData).not.toHaveBeenCalled();
        await waitFor(() =>
            expect(mocks.previewInviteEmailTemplateContent).toHaveBeenLastCalledWith(
                expect.objectContaining({ tenantId: undefined }),
            ),
        );
        expect(mocks.createInviteEmailTemplate).not.toHaveBeenCalled();
        expect(mocks.updateInviteEmailTemplate).not.toHaveBeenCalled();
    });

    it('uses the active tenant without offering cross-tenant preview selection', async () => {
        mocks.useUserRoles.mockReturnValue({ isSuperAdmin: false, tenantId: 40, hasRole: asTenantAdmin });
        renderDialog({ templateKind: 'COUNSELLOR_INVITE' });
        // A tenant admin sees the Träger and Berater invites but not the contract
        // forward (see the tenant-admin block below), so the shared helper's three-row wait does not apply.
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        await userEvent.setup().click(screen.getByRole('button', { name: 'New template' }));
        expect(screen.queryByLabelText('Preview in the design of')).not.toBeInTheDocument();
        expect(mocks.useTenantsData).not.toHaveBeenCalled();
        await waitFor(() =>
            expect(mocks.previewInviteEmailTemplateContent).toHaveBeenLastCalledWith(
                expect.objectContaining({ tenantId: 40 }),
            ),
        );
    });

    it('previews through the backend renderer, not a local re-implementation', async () => {
        const user = userEvent.setup();
        renderDialog();

        const withinDialog = await openCreateForm(user);
        await user.type(withinDialog.getByLabelText('Betreff'), 'Welcome to ORISO');
        fireEvent.change(withinDialog.getByLabelText('Inhalt'), {
            target: { value: 'Hello {{firstName}},\n\nuse the button to finish setup.' },
        });

        // Raw, tokens unresolved, with the kind that selects the sample content.
        await waitFor(() =>
            expect(mocks.previewInviteEmailTemplateContent).toHaveBeenCalledWith(
                expect.objectContaining({
                    kind: 'TENANT_INVITE',
                    subject: 'Welcome to ORISO',
                    body: 'Hello {{firstName}},\n\nuse the button to finish setup.',
                }),
            ),
        );

        // …and the answer is shown verbatim, never rebuilt from the fields.
        await waitFor(() => expect(previewSrcDoc()).toBe('<!doctype html><html><body>SERVER RENDERED</body></html>'));
    });

    it('sends a typoed token to the renderer untouched instead of judging it locally', async () => {
        const user = userEvent.setup();
        renderDialog();

        const withinDialog = await openCreateForm(user);
        await user.type(withinDialog.getByLabelText('Betreff'), 'S');
        fireEvent.change(withinDialog.getByLabelText('Inhalt'), { target: { value: 'Hallo {{typo}}' } });

        // Which tokens are "unknown" is the renderer's call now — there is exactly
        // one substitution implementation and the composer is not it.
        await waitFor(() =>
            expect(mocks.previewInviteEmailTemplateContent).toHaveBeenCalledWith(
                expect.objectContaining({ body: 'Hallo {{typo}}' }),
            ),
        );
    });

    it('inserts a picked token at the caret and previews the raw result', async () => {
        const user = userEvent.setup();
        renderDialog();

        const withinDialog = await openCreateForm(user);
        fireEvent.change(withinDialog.getByLabelText('Inhalt'), { target: { value: 'Guten Tag ' } });

        // D1: the subject no longer carries a picker, so the body's is the ONLY one.
        const pickers = withinDialog.getAllByRole('button', { name: 'Platzhalter einfügen' });
        expect(pickers).toHaveLength(1);
        await user.click(pickers[0]);
        await user.click(await screen.findByRole('menuitem', { name: /Vorname/ }));

        await waitFor(() => expect(withinDialog.getByLabelText('Inhalt')).toHaveValue('Guten Tag {{firstName}}'));
        await waitFor(() =>
            expect(mocks.previewInviteEmailTemplateContent).toHaveBeenCalledWith(
                expect.objectContaining({ body: 'Guten Tag {{firstName}}' }),
            ),
        );
    });

    it('offers a retry instead of a blank panel when the preview cannot be rendered', async () => {
        mocks.previewInviteEmailTemplateContent.mockRejectedValue(new Error('boom'));
        const user = userEvent.setup();
        renderDialog();

        const withinDialog = await openCreateForm(user);
        await user.type(withinDialog.getByLabelText('Betreff'), 'S');

        expect(await screen.findByText('Preview could not be rendered.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });

    it('removes the active toggle from the editor', async () => {
        const user = userEvent.setup();
        renderDialog();
        const dialog = await openCreateForm(user);
        expect(dialog.queryByRole('switch')).not.toBeInTheDocument();
    });

    it('no longer renders the hardcoded token code hint', async () => {
        const user = userEvent.setup();
        renderDialog();

        await openCreateForm(user);
        expect(screen.queryByText('Available placeholders:')).not.toBeInTheDocument();
    });

    it('opens a prefilled edit form on row double-click and updates the template', async () => {
        const user = userEvent.setup();
        mocks.updateInviteEmailTemplate.mockResolvedValue({ ...tenantTemplate, subject: 'Servus' });
        renderDialog();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        fireEvent.doubleClick(screen.getAllByTestId('template-row')[0]);

        const dialog = screen.getByRole('dialog');
        const withinDialog = within(dialog);
        expect(withinDialog.getByLabelText('Vorlagenname')).toHaveValue('Default tenant template');

        fireEvent.change(withinDialog.getByLabelText('Betreff'), { target: { value: 'Servus' } });
        await user.click(withinDialog.getByRole('button', { name: 'save' }));
        expect(mocks.updateInviteEmailTemplate).not.toHaveBeenCalled();
        await user.click(withinDialog.getByRole('button', { name: 'Überschreiben' }));

        await waitFor(() =>
            expect(mocks.updateInviteEmailTemplate).toHaveBeenCalledWith(
                1,
                expect.objectContaining({ subject: 'Servus' }),
            ),
        );
    });

    // #1127: below 600px the Kind column is hidden, so the name cell carries the kind as its second line.
    it('repeats the kind under the template name for phones', async () => {
        renderDialog();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        const rows = screen.getAllByTestId('template-row');
        expect(within(rows[0]).getByTestId('template-kind-line')).toHaveTextContent('TENANT_INVITE');
        expect(within(rows[2]).getByTestId('template-kind-line')).toHaveTextContent('COUNSELLOR_INVITE');
    });

    // #1127: a double-click does not exist on a phone (double-tap zooms), so there one tap opens the editor.
    it('opens the editor on a single tap on a phone when templates are only managed, not picked', async () => {
        const { matchMedia } = window;
        window.matchMedia = ((query: string) => ({
            ...matchMedia(query),
            matches: query.includes('max-width: 599px'),
        })) as typeof window.matchMedia;
        try {
            renderDialog();
            await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
            fireEvent.click(screen.getAllByTestId('template-row')[0]);

            expect(within(screen.getByRole('dialog')).getByLabelText('Vorlagenname')).toHaveValue(
                'Default tenant template',
            );
        } finally {
            window.matchMedia = matchMedia;
        }
    });

    it('does not open the editor on a single click on a wider screen', async () => {
        renderDialog();
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        fireEvent.click(screen.getAllByTestId('template-row')[0]);

        expect(screen.queryByLabelText('Vorlagenname')).not.toBeInTheDocument();
    });

    it('loads an existing template from the footer and overwrites that same template', async () => {
        const user = userEvent.setup();
        mocks.updateInviteEmailTemplate.mockResolvedValue(tenantTemplateShort);
        renderDialog();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        fireEvent.doubleClick(screen.getAllByTestId('template-row')[0]);

        const withinDialog = within(screen.getByRole('dialog'));
        await user.selectOptions(withinDialog.getByLabelText('Existing templates'), '4');

        // The other template's stored values are loaded into the editor…
        expect(withinDialog.getByLabelText('Vorlagenname')).toHaveValue('Short tenant template');
        expect(withinDialog.getByLabelText('Betreff')).toHaveValue('Kurz');
        expect(withinDialog.getByLabelText('Inhalt')).toHaveValue('Link: {{inviteLink}}');

        // …and saving persists against THAT template's id.
        await user.click(withinDialog.getByRole('button', { name: 'save' }));
        expect(mocks.updateInviteEmailTemplate).not.toHaveBeenCalled();
        await user.click(withinDialog.getByRole('button', { name: 'Überschreiben' }));
        await waitFor(() =>
            expect(mocks.updateInviteEmailTemplate).toHaveBeenCalledWith(
                4,
                expect.objectContaining({ subject: 'Kurz' }),
            ),
        );
    });

    it('loads a protected system template as a new draft without overwriting the system template', async () => {
        const user = userEvent.setup();
        const systemTemplate = { ...tenantTemplateShort, systemDefault: true, editable: false };
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) => {
            if (kind === 'TENANT_INVITE') return Promise.resolve([tenantTemplate, systemTemplate]);
            if (kind === 'COUNSELLOR_INVITE') return Promise.resolve([counsellorTemplate]);
            return Promise.resolve([]);
        });
        mocks.createInviteEmailTemplate.mockResolvedValue({ ...tenantTemplateShort, id: 9, name: 'Kopie' });
        renderDialog();
        const dialog = await openCreateForm(user);
        await user.selectOptions(dialog.getByLabelText('Existing templates'), '4');
        expect(dialog.getByLabelText('Vorlagenname')).toHaveValue(systemTemplate.name);
        expect(dialog.getByLabelText('Betreff')).toHaveValue('Kurz');
        expect(dialog.getByLabelText('Inhalt')).toHaveValue('Link: {{inviteLink}}');
        await user.clear(dialog.getByLabelText('Vorlagenname'));
        await user.type(dialog.getByLabelText('Vorlagenname'), 'Kopie');
        await user.click(dialog.getByRole('button', { name: 'save' }));
        await waitFor(() => expect(mocks.createInviteEmailTemplate).toHaveBeenCalledTimes(1));
        expect(mocks.createInviteEmailTemplate).toHaveBeenCalledWith(
            expect.objectContaining({ name: 'Kopie', subject: 'Kurz', body: 'Link: {{inviteLink}}' }),
        );
        expect(mocks.updateInviteEmailTemplate).not.toHaveBeenCalled();
    });

    it('keeps an edited draft when cancelling the overwrite confirmation', async () => {
        const user = userEvent.setup();
        renderDialog();
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        fireEvent.doubleClick(screen.getAllByTestId('template-row')[0]);
        const dialog = within(screen.getByRole('dialog'));
        fireEvent.change(dialog.getByLabelText('Betreff'), { target: { value: 'Edited subject' } });
        await user.click(dialog.getByRole('button', { name: 'save' }));
        expect(mocks.updateInviteEmailTemplate).not.toHaveBeenCalled();
        expect(dialog.getByRole('button', { name: 'Überschreiben' })).toBeInTheDocument();
        await user.click(dialog.getByRole('button', { name: 'Abbrechen' }));
        expect(dialog.getByLabelText('Betreff')).toHaveValue('Edited subject');
        expect(dialog.getByLabelText('Vorlagenname')).toHaveValue(tenantTemplate.name);
        expect(mocks.updateInviteEmailTemplate).not.toHaveBeenCalled();
    });

    it('asks in the dialog before a template switch discards unsaved edits', async () => {
        const user = userEvent.setup();
        renderDialog();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        fireEvent.doubleClick(screen.getAllByTestId('template-row')[0]);
        const withinDialog = within(screen.getByRole('dialog'));

        // Make the draft dirty, then trigger the switch: the dialog itself turns
        // into the discard question instead of navigating.
        fireEvent.change(withinDialog.getByLabelText('Betreff'), { target: { value: 'Edited subject' } });
        await user.selectOptions(withinDialog.getByLabelText('Existing templates'), '4');
        // The mocked `t` echoes keys that carry no fallback (the Modal title/description).
        expect(withinDialog.getByText('links.templates.discardTitle')).toBeInTheDocument();
        expect(withinDialog.getByText('links.templates.discardDescription')).toBeInTheDocument();

        // Abbrechen returns to the untouched draft.
        await user.click(withinDialog.getByRole('button', { name: 'Abbrechen' }));
        expect(withinDialog.queryByText('links.templates.discardTitle')).not.toBeInTheDocument();
        expect(withinDialog.getByLabelText('Betreff')).toHaveValue('Edited subject');

        // Verwerfen performs the parked intent.
        await user.selectOptions(withinDialog.getByLabelText('Existing templates'), '4');
        await user.click(withinDialog.getByRole('button', { name: 'Verwerfen' }));
        expect(withinDialog.getByLabelText('Betreff')).toHaveValue('Kurz');
    });

    it('switches without asking while the draft is clean', async () => {
        const user = userEvent.setup();
        renderDialog();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        fireEvent.doubleClick(screen.getAllByTestId('template-row')[0]);
        const withinDialog = within(screen.getByRole('dialog'));

        await user.selectOptions(withinDialog.getByLabelText('Existing templates'), '4');

        expect(withinDialog.queryByText('links.templates.discardTitle')).not.toBeInTheDocument();
        expect(withinDialog.getByLabelText('Betreff')).toHaveValue('Kurz');
    });

    /*
     * The prompt must be a state of the open dialog (house M3 anatomy), never a
     * native browser confirm — those cannot be styled and look broken next to
     * the rest of the admin.
     */
    it('never uses a native window.confirm for the discard question', async () => {
        const user = userEvent.setup();
        // Restored in afterEach, not here: a failing assertion below would otherwise
        // leak the mocked confirm into every later test.
        const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
        renderDialog();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        fireEvent.doubleClick(screen.getAllByTestId('template-row')[0]);
        const withinDialog = within(screen.getByRole('dialog'));
        fireEvent.change(withinDialog.getByLabelText('Betreff'), { target: { value: 'Edited subject' } });

        await user.selectOptions(withinDialog.getByLabelText('Existing templates'), '4');

        expect(confirmSpy).not.toHaveBeenCalled();
        expect(withinDialog.getByText('links.templates.discardTitle')).toBeInTheDocument();
    });

    it('keeps X closing the whole dialog while Abbrechen steps back to the list', async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        renderDialog({ onClose });

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        fireEvent.doubleClick(screen.getAllByTestId('template-row')[0]);

        // Cancel: back to the template list, the dialog itself stays open — and with a
        // clean draft nothing may ask for confirmation on the way.
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'cancel' }));
        expect(screen.queryByText('links.templates.discardTitle')).not.toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));

        // X in the form view: closes the whole templates dialog (parity with
        // the pre-module form, where every dismiss gesture reached the parent).
        fireEvent.doubleClick(screen.getAllByTestId('template-row')[0]);
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
        expect(screen.queryByText('links.templates.discardTitle')).not.toBeInTheDocument();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('asks before a dismiss gesture discards unsaved edits', async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        renderDialog({ onClose });

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        fireEvent.doubleClick(screen.getAllByTestId('template-row')[0]);
        const withinDialog = within(screen.getByRole('dialog'));
        fireEvent.change(withinDialog.getByLabelText('Betreff'), { target: { value: 'Edited subject' } });

        // X shows the question instead of closing…
        await user.click(withinDialog.getByRole('button', { name: 'Close' }));
        expect(withinDialog.getByText('links.templates.discardTitle')).toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();

        // …and only Verwerfen closes the whole dialog.
        await user.click(withinDialog.getByRole('button', { name: 'Verwerfen' }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    /*
     * #751 review (Major): a dismiss gesture while the question is up used to run
     * guardDraft(onClose) again — the draft was still dirty, so it parked a SECOND
     * intent over the pending one. Escape then "Verwerfen" closed the whole dialog
     * instead of performing the switch the admin had asked for.
     */
    it('treats X while the discard question is open as Abbrechen, keeping draft and parked intent', async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        renderDialog({ onClose });

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        fireEvent.doubleClick(screen.getAllByTestId('template-row')[0]);
        const withinDialog = within(screen.getByRole('dialog'));
        fireEvent.change(withinDialog.getByLabelText('Betreff'), { target: { value: 'Edited subject' } });

        // Park a template switch, then dismiss the question with X.
        await user.selectOptions(withinDialog.getByLabelText('Existing templates'), '4');
        await user.click(withinDialog.getByRole('button', { name: 'Close' }));

        // Question gone, dialog still open, draft intact — and no second intent parked.
        expect(withinDialog.queryByText('links.templates.discardTitle')).not.toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();
        expect(withinDialog.getByLabelText('Betreff')).toHaveValue('Edited subject');

        // Asking again and confirming performs the ORIGINAL intent (switch), not a close.
        await user.selectOptions(withinDialog.getByLabelText('Existing templates'), '4');
        await user.click(withinDialog.getByRole('button', { name: 'Verwerfen' }));
        expect(withinDialog.getByLabelText('Betreff')).toHaveValue('Kurz');
        expect(onClose).not.toHaveBeenCalled();
    });

    it('moves focus to the safe action when the discard question appears', async () => {
        const user = userEvent.setup();
        renderDialog();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));
        fireEvent.doubleClick(screen.getAllByTestId('template-row')[0]);
        const withinDialog = within(screen.getByRole('dialog'));
        fireEvent.change(withinDialog.getByLabelText('Betreff'), { target: { value: 'Edited subject' } });

        await user.selectOptions(withinDialog.getByLabelText('Existing templates'), '4');

        // Not <body>: the form wrapper goes inert, so focus has to be moved deliberately.
        expect(withinDialog.getByRole('button', { name: 'Abbrechen' })).toHaveFocus();
    });

    it('describes the disabled save button with the incomplete hint', async () => {
        const user = userEvent.setup();
        renderDialog();

        const withinDialog = await openCreateForm(user);
        expect(withinDialog.getByRole('button', { name: 'save' })).toHaveAccessibleDescription(
            'Zum Speichern fehlt noch: Vorlagenname, Betreff, Inhalt.',
        );

        await user.type(withinDialog.getByLabelText('Vorlagenname'), 'Name');
        expect(withinDialog.getByRole('button', { name: 'save' })).toHaveAccessibleDescription(
            'Zum Speichern fehlt noch: Betreff, Inhalt.',
        );
        await user.type(withinDialog.getByLabelText('Betreff'), 'Betreff');
        fireEvent.change(withinDialog.getByLabelText('Inhalt'), { target: { value: 'Inhalt' } });
        expect(withinDialog.getByRole('button', { name: 'save' })).not.toHaveAccessibleDescription();
    });

    it('keeps the load failure and its retry in the form view', async () => {
        mocks.listInviteEmailTemplates.mockRejectedValue(new Error('down'));
        renderDialog({ initialView: 'create' });

        // The failure belongs to the whole dialog: opening straight into the form must not hide it.
        expect(await screen.findByLabelText('Betreff')).toBeInTheDocument();
        const popup = await screen.findByTestId('snackbar');
        expect(popup).toHaveAttribute('data-severity', 'error');
        expect(popup).toHaveTextContent('Could not load templates');
        expect(within(popup).getByRole('button', { name: 'notify.retry' })).toBeInTheDocument();
    });

    it('prefills the create deep link from initialTemplateId ("Neu aus …")', async () => {
        renderDialog({ initialView: 'create', initialTemplateId: 4 });

        // The list dialog shows first while templates load, then the form
        // replaces it — query globally instead of pinning the first dialog node.
        const subject = await screen.findByLabelText('Betreff');
        await waitFor(() => expect(subject).toHaveValue('Kurz'));
        expect(screen.getByLabelText('Inhalt')).toHaveValue('Link: {{inviteLink}}');
        // Copied contents, but a NEW template: the name stays empty.
        expect(screen.getByLabelText('Vorlagenname')).toHaveValue('');
    });

    it('selects a template when its name is clicked in picker mode', async () => {
        const user = userEvent.setup();
        const onSelect = vi.fn();
        renderDialog({ onSelect });

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));

        await user.click(screen.getByRole('button', { name: 'Default tenant template' }));

        expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    });

    it('leaves templates of another kind or inactive ones unselectable', async () => {
        const user = userEvent.setup();
        const onSelect = vi.fn();
        renderDialog({ onSelect });

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));

        // Inactive COUNSELLOR_INVITE template in a TENANT_INVITE tab: plain text, and a
        // row click must not hand it to the composer either.
        expect(screen.queryByRole('button', { name: 'Default counsellor template' })).not.toBeInTheDocument();
        await user.click(screen.getAllByTestId('template-row')[2]);

        expect(onSelect).not.toHaveBeenCalled();
    });

    it('keeps the edit button working in picker mode instead of selecting', async () => {
        const user = userEvent.setup();
        const onSelect = vi.fn();
        renderDialog({ onSelect });

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(3));

        await user.click(within(screen.getAllByTestId('template-row')[0]).getByRole('button', { name: 'Edit' }));

        expect(onSelect).not.toHaveBeenCalled();
        expect(within(screen.getByRole('dialog')).getByLabelText('Vorlagenname')).toHaveValue(
            'Default tenant template',
        );
    });

    it('shows the translated error message (not raw server text) when create fails', async () => {
        const user = userEvent.setup();
        mocks.createInviteEmailTemplate.mockRejectedValue(new Error('CATCH_ALL'));
        renderDialog();

        const withinDialog = await openCreateForm(user);

        await user.type(withinDialog.getByLabelText('Vorlagenname'), 'Broken template');
        await user.type(withinDialog.getByLabelText('Betreff'), 'Subject');
        fireEvent.change(withinDialog.getByLabelText('Inhalt'), { target: { value: 'Body' } });

        await user.click(withinDialog.getByRole('button', { name: 'save' }));

        expect(await screen.findByText('Could not create template')).toBeInTheDocument();
        expect(screen.queryByText('CATCH_ALL')).not.toBeInTheDocument();
    });
});

/**
 * Invite e-mail templates carry no tenant: one text is shared by the whole
 * platform and each tenant's branding is applied at render time. A tenant admin
 * therefore never has "their own" template to manage — only the kind their Links
 * tab sends with, and no edit, because an edit to a shared template changes the
 * mail every other tenant sends (v2.0.8 QA 1.13).
 */
describe('EmailTemplatesDialog — a tenant admin', () => {
    beforeEach(() => {
        mocks.listInviteEmailTemplates.mockReset();
        mocks.createInviteEmailTemplate.mockReset();
        mocks.updateInviteEmailTemplate.mockReset();
        mocks.deleteInviteEmailTemplate.mockReset();
        mocks.useUserRoles.mockReturnValue({ isSuperAdmin: false, tenantId: 40, hasRole: asTenantAdmin });
        mocks.useTenantsData.mockReturnValue({ data: undefined, isLoading: false, isError: false });
        mocks.previewInviteEmailTemplateContent.mockResolvedValue({
            templateId: null,
            templateName: null,
            kind: 'COUNSELLOR_INVITE',
            language: 'de',
            subject: 'Willkommen',
            html: '<!doctype html><html><body>OK</body></html>',
            plainText: 'OK',
            sampleAcceptUrl: 'https://app.example/account-invite/SAMPLE',
        });
        // The Träger kind is on offer to a Träger admin too; these tests are about the Berater kind.
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(kind === 'COUNSELLOR_INVITE' ? [counsellorTemplate] : []),
        );
    });

    const renderAsTenantAdmin = () =>
        render(<EmailTemplatesDialog templateKind="COUNSELLOR_INVITE" onClose={vi.fn()} onChanged={vi.fn()} />);

    it('asks for the Träger and Berater invites, never for the contract forward', async () => {
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        const requestedKinds = mocks.listInviteEmailTemplates.mock.calls.map(([kind]) => kind);
        expect(requestedKinds.sort()).toEqual(['COUNSELLOR_INVITE', 'TENANT_INVITE']);
        expect(requestedKinds).not.toContain('DPA_FORWARD');
    });

    // Disable, don't hide: the role may not change it, but must see it.
    it('shows the edit on a shared template disabled instead of hiding it', async () => {
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    });

    it('explains the disabled edit in one keyboard-reachable tooltip', async () => {
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        const editButton = screen.getByRole('button', { name: 'Edit' });
        expect(editButton.closest('[title]')).toBeNull();
        const trigger = editButton.closest('[tabindex="0"]') as HTMLElement;
        expect(trigger).not.toBeNull();

        act(() => trigger.focus());

        expect(screen.getByRole('tooltip')).toHaveTextContent('Nur Plattform-Admins können geteilte Vorlagen ändern');
        expect(trigger).toHaveAttribute('aria-describedby', screen.getByRole('tooltip').id);
    });

    // The table body scrolls and clips; a bubble rendered inside it was cut off under the header.
    it('renders the lock reason outside the table, so its scroll container cannot clip it', async () => {
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        const trigger = screen.getByRole('button', { name: 'Edit' }).closest('[tabindex="0"]') as HTMLElement;
        act(() => trigger.focus());

        const tooltip = screen.getByRole('tooltip');
        expect(tooltip.closest('table')).toBeNull();
        expect(tooltip.closest('.ant-table-body')).toBeNull();
        expect(tooltip.parentElement).toBe(document.body);
    });

    // `editable` is the server's per-row answer; the role rule is only the fallback.
    it('lets a Träger admin edit their own Träger’s template', async () => {
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(
                kind === 'COUNSELLOR_INVITE' ? [{ ...counsellorTemplate, tenantId: 40, editable: true }] : [],
            ),
        );
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled();
    });

    it('keeps the platform’s own template read-only for a Träger admin', async () => {
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(
                kind === 'COUNSELLOR_INVITE' ? [{ ...counsellorTemplate, tenantId: null, editable: false }] : [],
            ),
        );
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    });

    it('saves a double-clicked own template as an update, not as a new template', async () => {
        const user = userEvent.setup();
        const ownTemplate = { ...counsellorTemplate, tenantId: 40, editable: true };
        mocks.updateInviteEmailTemplate.mockResolvedValue({ ...ownTemplate, subject: 'Servus' });
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(kind === 'COUNSELLOR_INVITE' ? [ownTemplate] : []),
        );
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        fireEvent.doubleClick(screen.getByTestId('template-row'));

        const withinDialog = within(screen.getByRole('dialog'));
        expect(await withinDialog.findByDisplayValue('Welcome')).toBeInTheDocument();
        fireEvent.change(withinDialog.getByLabelText('Betreff'), { target: { value: 'Servus' } });
        await user.click(withinDialog.getByRole('button', { name: 'save' }));
        expect(mocks.updateInviteEmailTemplate).not.toHaveBeenCalled();
        await user.click(withinDialog.getByRole('button', { name: 'Überschreiben' }));

        await waitFor(() =>
            expect(mocks.updateInviteEmailTemplate).toHaveBeenCalledWith(2, {
                kind: 'COUNSELLOR_INVITE',
                name: 'Default counsellor template',
                language: 'en',
                subject: 'Servus',
                body: 'Hi {{firstName}}',
                active: false,
            }),
        );
        expect(mocks.createInviteEmailTemplate).not.toHaveBeenCalled();
    });

    it('names the shared template as the lock reason only for an unowned row', async () => {
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(
                kind === 'COUNSELLOR_INVITE' ? [{ ...counsellorTemplate, tenantId: null, editable: false }] : [],
            ),
        );
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        const trigger = screen.getByRole('button', { name: 'Edit' }).closest('[tabindex="0"]') as HTMLElement;
        act(() => trigger.focus());

        expect(screen.getByRole('tooltip')).toHaveTextContent('Nur Plattform-Admins können geteilte Vorlagen ändern');
    });

    it('gives the general lock reason for another Träger’s template', async () => {
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(
                kind === 'COUNSELLOR_INVITE' ? [{ ...counsellorTemplate, tenantId: 41, editable: false }] : [],
            ),
        );
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        const trigger = screen.getByRole('button', { name: 'Edit' }).closest('[tabindex="0"]') as HTMLElement;
        act(() => trigger.focus());

        expect(screen.getByRole('tooltip')).toHaveTextContent('Sie haben keine Berechtigung, diese Vorlage zu ändern');
    });

    it('leaves creating a template open to a Träger admin', async () => {
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        expect(screen.getByRole('button', { name: 'New template' })).toBeEnabled();
    });

    it('does not open the edit form on a double-click either', async () => {
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        fireEvent.doubleClick(screen.getByTestId('template-row'));

        // The form would show the stored subject in an editable field.
        expect(screen.queryByDisplayValue('Welcome')).not.toBeInTheDocument();
    });

    it('offers the Träger and Berater invite, not the contract forward, as the kind of a new template', async () => {
        const user = userEvent.setup();
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        await user.click(screen.getByRole('button', { name: 'New template' }));

        const kindOptions = within(screen.getByLabelText('Template for'))
            .getAllByRole('option')
            .map((option) => option.getAttribute('value'))
            .filter(Boolean);
        expect(kindOptions.sort()).toEqual(['COUNSELLOR_INVITE', 'TENANT_INVITE']);
    });

    it('cannot reach a shared template’s edit form through the editor’s template menu', async () => {
        // "Vorlage wählen" in the editor switches the form to editing that
        // template, and save then PUTs it — the same change the hidden Edit
        // button withholds. For a tenant admin the pick starts a new template
        // from it instead, so the shared one is never written.
        const user = userEvent.setup();
        mocks.createInviteEmailTemplate.mockResolvedValue({ ...counsellorTemplate, id: 9, name: 'Eigene' });
        renderAsTenantAdmin();

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        await user.click(screen.getByRole('button', { name: 'New template' }));
        const withinDialog = within(screen.getByRole('dialog'));
        await user.selectOptions(withinDialog.getByLabelText('Existing templates'), '2');

        // Read-only content is loaded as a NEW draft; saving must never update its source.
        expect(withinDialog.getByLabelText('Vorlagenname')).toHaveValue(counsellorTemplate.name);
        expect(withinDialog.getByLabelText('Betreff')).toHaveValue('Welcome');

        await user.clear(withinDialog.getByLabelText('Vorlagenname'));
        await user.type(withinDialog.getByLabelText('Vorlagenname'), 'Eigene');
        await user.click(withinDialog.getByRole('button', { name: 'save' }));

        await waitFor(() => expect(mocks.createInviteEmailTemplate).toHaveBeenCalledTimes(1));
        expect(mocks.updateInviteEmailTemplate).not.toHaveBeenCalled();
    });
});

/**
 * A Beratungsstellen admin only writes and sends Berater invites: the Träger invite and the
 * contract forward are neither listed nor offered as the kind of a new template.
 */
describe('EmailTemplatesDialog — a Beratungsstellen admin', () => {
    beforeEach(() => {
        mocks.listInviteEmailTemplates.mockReset();
        mocks.useUserRoles.mockReturnValue({
            isSuperAdmin: false,
            tenantId: 40,
            hasRole: hasRoleFor(UserRole.AgencyAdmin, UserRole.UserAdmin),
        });
        mocks.useTenantsData.mockReturnValue({ data: undefined, isLoading: false, isError: false });
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(kind === 'COUNSELLOR_INVITE' ? [counsellorTemplate] : []),
        );
    });

    it('asks for the Berater invite only', async () => {
        render(<EmailTemplatesDialog templateKind="COUNSELLOR_INVITE" onClose={vi.fn()} onChanged={vi.fn()} />);

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        expect(mocks.listInviteEmailTemplates.mock.calls.map(([kind]) => kind)).toEqual(['COUNSELLOR_INVITE']);
    });

    it('offers the Berater invite as the only kind of a new template', async () => {
        const user = userEvent.setup();
        render(<EmailTemplatesDialog templateKind="COUNSELLOR_INVITE" onClose={vi.fn()} onChanged={vi.fn()} />);

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        await user.click(screen.getByRole('button', { name: 'New template' }));

        const kindOptions = within(screen.getByLabelText('Template for'))
            .getAllByRole('option')
            .map((option) => option.getAttribute('value'))
            .filter(Boolean);
        expect(kindOptions).toEqual(['COUNSELLOR_INVITE']);
    });
});

describe('EmailTemplatesDialog — the platform admin', () => {
    beforeEach(() => {
        mocks.listInviteEmailTemplates.mockReset();
        mocks.useUserRoles.mockReturnValue({ isSuperAdmin: true, tenantId: 0, hasRole: () => true });
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) => {
            if (kind === 'TENANT_INVITE') return Promise.resolve([tenantTemplate]);
            if (kind === 'COUNSELLOR_INVITE') return Promise.resolve([counsellorTemplate]);
            return Promise.resolve([]);
        });
    });

    it('still sees every kind and may edit them', async () => {
        render(<EmailTemplatesDialog templateKind="TENANT_INVITE" onClose={vi.fn()} onChanged={vi.fn()} />);

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(2));
        const requestedKinds = mocks.listInviteEmailTemplates.mock.calls.map(([kind]) => kind).sort();
        expect(requestedKinds).toEqual(['COUNSELLOR_INVITE', 'DPA_FORWARD', 'TENANT_INVITE']);
        expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(2);
    });

    it('lets the platform admin edit system text while preserving its fixed template identity', async () => {
        const user = userEvent.setup();
        const systemTemplate = { ...tenantTemplate, systemDefault: true, editable: true };
        mocks.useTenantsData.mockReturnValue({ data: undefined, isLoading: false, isError: false });
        mocks.previewInviteEmailTemplateContent.mockResolvedValue({
            subject: 'System preview',
            html: '<!doctype html><html><body>System preview</body></html>',
            plainText: 'System preview',
        });
        mocks.updateInviteEmailTemplate.mockReset();
        mocks.createInviteEmailTemplate.mockReset();
        mocks.updateInviteEmailTemplate.mockResolvedValue({ ...systemTemplate, name: 'Updated system name' });
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(kind === 'TENANT_INVITE' ? [systemTemplate] : []),
        );
        render(<EmailTemplatesDialog templateKind="TENANT_INVITE" onClose={vi.fn()} onChanged={vi.fn()} />);
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
        await user.click(screen.getByRole('button', { name: 'Edit' }));
        const dialog = within(screen.getByRole('dialog'));
        expect(dialog.getByLabelText('Template for')).toBeDisabled();
        expect(dialog.getByLabelText('Language')).toBeDisabled();
        expect(dialog.getByLabelText('Vorlagenname')).toBeEnabled();
        expect(dialog.getByLabelText('Betreff')).toBeEnabled();
        expect(dialog.getByLabelText('Inhalt')).toBeEnabled();
        fireEvent.change(dialog.getByLabelText('Vorlagenname'), { target: { value: 'Updated system name' } });
        fireEvent.change(dialog.getByLabelText('Betreff'), { target: { value: 'Updated system subject' } });
        fireEvent.change(dialog.getByLabelText('Inhalt'), { target: { value: 'Updated system body' } });
        await user.click(dialog.getByRole('button', { name: 'save' }));
        expect(mocks.updateInviteEmailTemplate).not.toHaveBeenCalled();
        await user.click(dialog.getByRole('button', { name: 'Überschreiben' }));
        await waitFor(() =>
            expect(mocks.updateInviteEmailTemplate).toHaveBeenCalledWith(systemTemplate.id, {
                kind: systemTemplate.kind,
                language: systemTemplate.language,
                active: systemTemplate.active,
                name: 'Updated system name',
                subject: 'Updated system subject',
                body: 'Updated system body',
            }),
        );
        expect(mocks.createInviteEmailTemplate).not.toHaveBeenCalled();
    });

    // ORISO-Frontend#2926: a Träger's own template is sent in that Träger's design, so the
    // platform admin's preview of it must use that Träger too, not the platform design.
    it("previews a Träger's own template in that Träger's design", async () => {
        const user = userEvent.setup();
        const traegerTemplate = { ...counsellorTemplate, tenantId: 41, editable: true };
        mocks.previewInviteEmailTemplateContent.mockReset();
        mocks.previewInviteEmailTemplateContent.mockResolvedValue({
            subject: 'Träger preview',
            html: '<!doctype html><html><body>Träger preview</body></html>',
            plainText: 'Träger preview',
        });
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(kind === 'COUNSELLOR_INVITE' ? [traegerTemplate] : []),
        );
        render(<EmailTemplatesDialog templateKind="COUNSELLOR_INVITE" onClose={vi.fn()} onChanged={vi.fn()} />);
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        await user.click(screen.getByRole('button', { name: 'Edit' }));

        await waitFor(() =>
            expect(mocks.previewInviteEmailTemplateContent).toHaveBeenLastCalledWith(
                expect.objectContaining({ tenantId: 41 }),
            ),
        );
    });

    it('gives the general lock reason when the server denies a row to the platform admin', async () => {
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(
                kind === 'COUNSELLOR_INVITE' ? [{ ...counsellorTemplate, tenantId: null, editable: false }] : [],
            ),
        );
        render(<EmailTemplatesDialog templateKind="COUNSELLOR_INVITE" onClose={vi.fn()} onChanged={vi.fn()} />);

        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        const trigger = screen.getByRole('button', { name: 'Edit' }).closest('[tabindex="0"]') as HTMLElement;
        act(() => trigger.focus());

        expect(screen.getByRole('tooltip')).toHaveTextContent('Sie haben keine Berechtigung, diese Vorlage zu ändern');
    });
});

// The server scopes the list; the editor must preserve that ownership when loading,
// previewing and saving for both roles that use counsellor invitation templates.
describe.each([
    { role: 'Träger admin', hasRole: asTenantAdmin },
    { role: 'Beratungsstellen admin', hasRole: hasRoleFor(UserRole.AgencyAdmin, UserRole.UserAdmin) },
])('EmailTemplatesDialog — owned workflow for $role', ({ hasRole }) => {
    beforeEach(() => {
        mocks.listInviteEmailTemplates.mockReset();
        mocks.createInviteEmailTemplate.mockReset();
        mocks.updateInviteEmailTemplate.mockReset();
        mocks.deleteInviteEmailTemplate.mockReset();
        mocks.previewInviteEmailTemplateContent.mockReset();
        mocks.useUserRoles.mockReturnValue({ isSuperAdmin: false, tenantId: 40, hasRole });
        mocks.useTenantsData.mockReturnValue({ data: undefined, isLoading: false, isError: false });
        mocks.previewInviteEmailTemplateContent.mockResolvedValue({
            subject: 'Scoped preview',
            html: '<!doctype html><html><body>Scoped preview</body></html>',
            plainText: 'Scoped preview',
        });
    });

    it('loads its own template from the footer and updates it after confirmation in the current tenant', async () => {
        const user = userEvent.setup();
        const ownTemplate = { ...counsellorTemplate, tenantId: 40, editable: true, active: true };
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(kind === 'COUNSELLOR_INVITE' ? [ownTemplate] : []),
        );
        mocks.updateInviteEmailTemplate.mockResolvedValue({ ...ownTemplate, language: 'de' });
        render(<EmailTemplatesDialog templateKind="COUNSELLOR_INVITE" onClose={vi.fn()} onChanged={vi.fn()} />);
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(1));
        await user.click(screen.getByRole('button', { name: 'New template' }));
        const dialog = within(screen.getByRole('dialog'));
        await user.selectOptions(dialog.getByLabelText('Existing templates'), String(ownTemplate.id));
        expect(dialog.getByLabelText('Vorlagenname')).toHaveValue(ownTemplate.name);
        expect(dialog.queryByLabelText('Preview in the design of')).not.toBeInTheDocument();
        await user.selectOptions(dialog.getByLabelText('Language'), 'de');
        await waitFor(() =>
            expect(mocks.previewInviteEmailTemplateContent).toHaveBeenLastCalledWith(
                expect.objectContaining({ tenantId: 40, language: 'de' }),
            ),
        );
        await user.click(dialog.getByRole('button', { name: 'save' }));
        expect(mocks.updateInviteEmailTemplate).not.toHaveBeenCalled();
        await user.click(dialog.getByRole('button', { name: 'Überschreiben' }));
        await waitFor(() =>
            expect(mocks.updateInviteEmailTemplate).toHaveBeenCalledWith(
                ownTemplate.id,
                expect.objectContaining({ language: 'de', name: ownTemplate.name }),
            ),
        );
        expect(mocks.createInviteEmailTemplate).not.toHaveBeenCalled();
    });

    it('deletes its own template while protecting the system template', async () => {
        const user = userEvent.setup();
        const ownTemplate = { ...counsellorTemplate, id: 8, name: 'Own template', tenantId: 40, editable: true };
        const systemTemplate = { ...counsellorTemplate, systemDefault: true, editable: false };
        mocks.listInviteEmailTemplates.mockImplementation((kind: string) =>
            Promise.resolve(kind === 'COUNSELLOR_INVITE' ? [ownTemplate, systemTemplate] : []),
        );
        mocks.deleteInviteEmailTemplate.mockResolvedValue(undefined);
        render(<EmailTemplatesDialog templateKind="COUNSELLOR_INVITE" onClose={vi.fn()} onChanged={vi.fn()} />);
        await waitFor(() => expect(screen.getAllByTestId('template-row')).toHaveLength(2));
        const systemRow = screen.getByText(systemTemplate.name).closest('[data-testid="template-row"]') as HTMLElement;
        const ownRow = screen.getByText(ownTemplate.name).closest('[data-testid="template-row"]') as HTMLElement;
        expect(within(systemRow).getByRole('button', { name: 'Delete' })).toBeDisabled();
        await user.click(within(ownRow).getByRole('button', { name: 'Delete' }));
        await user.click(
            within(screen.getByRole('dialog').querySelector('.ant-modal-footer') as HTMLElement).getByRole('button', {
                name: 'Delete',
            }),
        );
        await waitFor(() => expect(mocks.deleteInviteEmailTemplate).toHaveBeenCalledWith(ownTemplate.id));
    });
});
