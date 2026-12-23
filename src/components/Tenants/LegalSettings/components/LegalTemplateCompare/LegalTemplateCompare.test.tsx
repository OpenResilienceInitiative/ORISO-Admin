import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { snackbar, SnackbarHost } from '../../../../Snackbar';
import type { M3RichTextEditorProps } from '../../../../FormPluginEditor/M3RichTextEditor';
import { LegalTemplateCompare, LegalTemplateCompareProps } from './index';
import type { LegalTemplateProposal } from '../../hooks/useLegalProposalInbox';

vi.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key),
        i18n: { language: 'de' },
    }),
}));

vi.mock('../../../../DpaLegalForm/DpaLegalReader', () => ({
    DpaLegalReader: ({ html, testId }: { html: string; testId?: string }) => (
        <div data-testid={testId}>{html.replace(/<[^>]+>/g, '')}</div>
    ),
}));

const pending: LegalTemplateProposal = {
    id: 31,
    status: 'PENDING',
    revision: '31:0',
    createdAt: '2026-09-25T14:31:07',
    content: { de: '<p>Muster-Impressum der Plattform</p><script>alert(1)</script>' },
};

const MockEditor = ({
    comparison,
    snackbarSlot,
    editorLanguage = 'de',
}: Pick<M3RichTextEditorProps, 'comparison' | 'snackbarSlot'> & { editorLanguage?: string }) => (
    <div>
        <div id="test-proposal-editor" data-testid="own-draft-editor">
            Eigener Entwurf
        </div>
        {comparison && (
            <button type="button" onClick={() => comparison.onOpenChange?.(!comparison.open)}>
                {comparison.open ? 'Vergleich schließen' : 'Vorlage vergleichen'}
            </button>
        )}
        {comparison?.open && (
            <aside aria-label={comparison.title}>
                <div data-testid="legal-template-reader">
                    {(comparison.htmlByLanguage?.[editorLanguage] ?? comparison.html).replace(/<[^>]+>/g, '')}
                </div>
                {comparison.htmlByLanguage?.[editorLanguage] === undefined &&
                    comparison.fallbackNote?.(comparison.language ?? '')}
                {comparison.detail}
                {comparison.actions}
            </aside>
        )}
        {snackbarSlot}
    </div>
);

const renderCompare = (props: Partial<LegalTemplateCompareProps> = {}, editorLanguage = 'de') => {
    const onAdopt = vi.fn().mockResolvedValue(undefined);
    const onDismiss = vi.fn().mockResolvedValue(undefined);
    const view = render(
        <LegalTemplateCompare
            proposal={pending}
            source="platform"
            documentType="imprint"
            language="de"
            hasDraft={false}
            onAdopt={onAdopt}
            onDismiss={onDismiss}
            {...props}
        >
            <MockEditor editorLanguage={editorLanguage} />
        </LegalTemplateCompare>,
    );
    return { ...view, onAdopt, onDismiss };
};

describe('LegalTemplateCompare', () => {
    it('raises the new-template notice as a pop-up and opens one read-only reference', async () => {
        renderCompare();
        expect(screen.getByTestId('own-draft-editor')).toBeInTheDocument();
        expect(screen.getByText(/25\.09\.2026, 16:31/)).toBeInTheDocument();
        expect(screen.queryByTestId('legal-template-reader')).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.preview' }));
        const reader = screen.getByTestId('legal-template-reader');
        expect(reader).toHaveTextContent('Muster-Impressum der Plattform');
        expect(reader.querySelector('script')).toBeNull();
    });

    it('adopts into an empty draft only after opening the reference', async () => {
        const { onAdopt } = renderCompare();
        await userEvent.click(screen.getByRole('button', { name: 'Vorlage vergleichen' }));
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.adopt' }));
        expect(onAdopt).toHaveBeenCalledWith('CREATE_IF_EMPTY');
    });

    it('asks before replacing a saved draft', async () => {
        const { onAdopt } = renderCompare({ hasDraft: true });
        await userEvent.click(screen.getByRole('button', { name: 'Vorlage vergleichen' }));
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.adopt' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('legal.proposal.replace.content')).toBeInTheDocument();
        expect(onAdopt).not.toHaveBeenCalled();
        await userEvent.click(within(dialog).getByRole('button', { name: 'legal.proposal.replace.confirm' }));
        await waitFor(() => expect(onAdopt).toHaveBeenCalledWith('ARCHIVE_AND_REPLACE'));
    });

    it('says in the adopt view that the adopted text becomes their own (owner decision 2026-09-20)', async () => {
        renderCompare();
        await userEvent.click(screen.getByRole('button', { name: 'Vorlage vergleichen' }));
        expect(screen.getByText('legal.proposal.ownership.short')).toBeInTheDocument();
    });

    it('repeats the ownership sentence in the replace confirmation', async () => {
        renderCompare({ hasDraft: true, source: 'traeger' });
        await userEvent.click(screen.getByRole('button', { name: 'Vorlage vergleichen' }));
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.adopt' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('legal.proposal.ownership.traeger')).toBeInTheDocument();
    });

    it('lists every received template with state, date and sender, and reads one (#1024)', async () => {
        const history: LegalTemplateProposal[] = [
            { ...pending, id: 33, revision: '33:0', createdAt: '2026-10-02T08:00:00', content: { de: '<p>Neu</p>' } },
            {
                ...pending,
                id: 32,
                status: 'ADOPTED',
                revision: '32:1',
                createdAt: '2026-09-28T08:00:00',
                decidedAt: '2026-09-29T08:00:00',
                content: { de: '<p>Übernommen</p>' },
            },
            { ...pending, id: 31, status: 'SUPERSEDED', revision: '31:1', content: { de: '<p>Alt</p>' } },
        ];
        renderCompare({ proposal: history[0], history });
        await userEvent.click(screen.getByRole('button', { name: /legal.proposal.history.open/ }));
        const dialog = await screen.findByRole('dialog');
        const rows = within(dialog).getAllByRole('listitem');
        expect(rows).toHaveLength(3);
        expect(rows[0]).toHaveTextContent('legal.proposal.history.status.PENDING');
        expect(rows[0]).toHaveTextContent('legal.proposal.source.platform');
        expect(rows[0]).toHaveTextContent('02.10.2026, 10:00');
        expect(rows[1]).toHaveTextContent('legal.proposal.history.status.ADOPTED');
        expect(rows[1]).toHaveTextContent('29.09.2026, 10:00');
        expect(rows[2]).toHaveTextContent('legal.proposal.history.status.SUPERSEDED');
        expect(within(dialog).getByText('legal.proposal.history.beside')).toBeInTheDocument();
        expect(within(rows[1]).getByRole('button')).toHaveAccessibleDescription(
            /legal\.proposal\.source\.platform.*legal\.proposal\.history\.status\.ADOPTED/,
        );
        await userEvent.click(within(rows[1]).getByRole('button'));
        expect(within(dialog).getByTestId('legal-proposal-history-reader')).toHaveTextContent('Übernommen');
    });

    it('keeps the history reachable when nothing is adoptable any more', async () => {
        const adopted: LegalTemplateProposal = { ...pending, status: 'ADOPTED' };
        renderCompare({ proposal: undefined, history: [adopted] });
        expect(screen.getByRole('button', { name: /legal.proposal.history.open/ })).toBeInTheDocument();
    });

    it('X hides only this visit; dismiss calls the publication-specific handler', async () => {
        const { onDismiss, unmount } = renderCompare();
        await userEvent.click(await screen.findByRole('button', { name: 'snackbar.close' }));
        expect(screen.queryByRole('button', { name: 'legal.proposal.preview' })).toBeNull();
        expect(onDismiss).not.toHaveBeenCalled();
        unmount();
        const second = renderCompare();
        expect(await screen.findByRole('button', { name: 'legal.proposal.preview' })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'legal.help.snackbar.dismiss' }));
        expect(second.onDismiss).toHaveBeenCalledTimes(1);
    });

    it('retains a dismissed publication for manual comparison without another notice', async () => {
        renderCompare({ proposal: { ...pending, status: 'DISMISSED' } });
        expect(screen.queryByRole('button', { name: 'legal.proposal.preview' })).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'Vorlage vergleichen' }));
        expect(screen.getByTestId('legal-template-reader')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'legal.proposal.dismiss' })).toBeNull();
    });

    it('lets a read-only inspector preview without acknowledging the recipient’s offer', async () => {
        const { onDismiss } = renderCompare({ readOnly: true });
        expect(screen.queryByRole('button', { name: 'legal.help.snackbar.dismiss' })).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.preview' }));
        expect(screen.getByTestId('legal-template-reader')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'legal.proposal.dismiss' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'legal.proposal.adopt' })).toBeDisabled();
        expect(onDismiss).not.toHaveBeenCalled();
    });
    it('cancelling replacement leaves the saved draft alone', async () => {
        const { onAdopt } = renderCompare({ hasDraft: true });
        await userEvent.click(screen.getByRole('button', { name: 'Vorlage vergleichen' }));
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.adopt' }));
        await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'cancel' }));
        expect(onAdopt).not.toHaveBeenCalled();
        expect(screen.getByTestId('own-draft-editor')).toHaveTextContent('Eigener Entwurf');
    });

    it('dismisses the reference without replacing or publishing the draft', async () => {
        const { onAdopt, onDismiss } = renderCompare({ hasDraft: true });
        await userEvent.click(screen.getByRole('button', { name: 'Vorlage vergleichen' }));
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.dismiss' }));
        expect(onDismiss).toHaveBeenCalledOnce();
        expect(onAdopt).not.toHaveBeenCalled();
        expect(screen.getByTestId('own-draft-editor')).toHaveTextContent('Eigener Entwurf');
    });

    it('shows which Fachbereiche follow the agency-wide publication', async () => {
        renderCompare({
            source: 'traeger',
            proposal: { ...pending, departmentImpact: { affected: 3, notAffected: 1, notAffectedTopicIds: [12] } },
        });
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.preview' }));
        const impact = screen.getByText(/legal.proposal.departmentImpact/);
        expect(impact).toHaveTextContent('"count":3');
        expect(impact).toHaveTextContent('"notAffected":1');
    });

    it('keeps replaced drafts readable when no received template remains', async () => {
        renderCompare({
            proposal: undefined,
            archives: [
                {
                    id: 9,
                    content: { de: '<p>Eigene Arbeit</p>' },
                    draftSavedAt: '2026-09-24T09:00:00',
                    archivedAt: '2026-09-25T14:40:00',
                },
            ],
        });
        await userEvent.click(screen.getByRole('button', { name: /legal.proposal.archives.open/ }));
        expect(within(await screen.findByRole('dialog')).getByTestId('legal-archive-reader')).toHaveTextContent(
            'Eigene Arbeit',
        );
    });

    it('renders only the existing editor when no template or archive exists', () => {
        renderCompare({ proposal: undefined });
        expect(screen.queryByRole('complementary')).toBeNull();
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getByTestId('own-draft-editor')).toBeInTheDocument();
    });

    it('announces a new publication after the current one was temporarily closed', async () => {
        const { rerender } = renderCompare();
        await userEvent.click(await screen.findByRole('button', { name: 'snackbar.close' }));
        rerender(
            <LegalTemplateCompare
                proposal={{ ...pending, id: 32, revision: '32:0' }}
                source="platform"
                documentType="imprint"
                language="de"
                hasDraft={false}
                onAdopt={vi.fn()}
                onDismiss={vi.fn()}
            >
                <MockEditor />
            </LegalTemplateCompare>,
        );
        expect(await screen.findByRole('button', { name: 'legal.proposal.preview' })).toBeInTheDocument();
    });
    it('names the fallback language when the edited language has no template', async () => {
        renderCompare({ language: 'en' }, 'en');
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.preview' }));
        expect(screen.getByText(/legal.proposal.otherLanguage/)).toHaveTextContent('"language":"de"');
    });

    it('follows the language being edited instead of the first one (#1724)', async () => {
        renderCompare(
            { proposal: { ...pending, content: { de: '<p>Vorlage DE</p>', en: '<p>Template EN</p>' } } },
            'en',
        );
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.preview' }));
        expect(screen.getByTestId('legal-template-reader')).toHaveTextContent('Template EN');
        expect(screen.queryByText(/legal.proposal.otherLanguage/)).toBeNull();
    });

    it('lets the admin choose whether the template replaces own Fachbereich texts (#1724)', async () => {
        const { onAdopt } = renderCompare({ ownTexts: { count: 2, ask: true } });
        await userEvent.click(screen.getByRole('button', { name: 'Vorlage vergleichen' }));
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.adopt' }));
        const dialog = await screen.findByRole('dialog');
        const confirm = within(dialog).getByRole('button', { name: 'legal.proposal.scope.confirm' });
        // A deliberate decision: nothing is preselected.
        expect(confirm).toBeDisabled();
        await userEvent.click(within(dialog).getByLabelText(/legal.proposal.scope.all/));
        await userEvent.click(confirm);
        await waitFor(() => expect(onAdopt).toHaveBeenCalledWith('CREATE_IF_EMPTY', true));
    });

    it('keeps own Fachbereich texts when the admin chooses so, and archives an existing draft', async () => {
        const { onAdopt } = renderCompare({ hasDraft: true, ownTexts: { count: 2, ask: true } });
        await userEvent.click(screen.getByRole('button', { name: 'Vorlage vergleichen' }));
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.adopt' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('legal.proposal.scope.replacesDraft')).toBeInTheDocument();
        await userEvent.click(within(dialog).getByLabelText('legal.proposal.scope.withoutOwnText'));
        await userEvent.click(within(dialog).getByRole('button', { name: 'legal.proposal.scope.confirm' }));
        await waitFor(() => expect(onAdopt).toHaveBeenCalledWith('ARCHIVE_AND_REPLACE', false));
    });

    it('one Fachbereich with its own text: adopting replaces it without asking, and says so', async () => {
        const { onAdopt } = renderCompare({ ownTexts: { count: 1, ask: false } });
        await userEvent.click(screen.getByRole('button', { name: 'Vorlage vergleichen' }));
        expect(screen.getByText('legal.proposal.scope.single')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.adopt' }));
        expect(onAdopt).toHaveBeenCalledWith('CREATE_IF_EMPTY', true);
    });
});

describe('received template while the document tile is closed', () => {
    afterEach(() => snackbar.clear());

    const ClosedTile = ({ readOnly = false }: { readOnly?: boolean }) => {
        const [open, setOpen] = useState(false);
        return (
            <>
                <SnackbarHost />
                <button type="button" onClick={() => setOpen(!open)}>
                    toggle tile
                </button>
                <LegalTemplateCompare
                    proposal={pending}
                    source="traeger"
                    documentType="imprint"
                    language="de"
                    hasDraft={false}
                    readOnly={readOnly}
                    tileOpen={open}
                    tileTarget="test-proposal-editor"
                    onOpenTile={() => setOpen(true)}
                    onAdopt={() => undefined}
                    onDismiss={() => undefined}
                >
                    <MockEditor />
                </LegalTemplateCompare>
                <span data-testid="tile-open">{String(open)}</span>
            </>
        );
    };

    it('announces the template once, opens its comparison and retains it after folding', async () => {
        render(<ClosedTile />);
        expect(await screen.findAllByRole('button', { name: 'legal.proposal.preview' })).toHaveLength(1);
        await userEvent.click(screen.getByRole('button', { name: 'legal.proposal.preview' }));
        expect(screen.getByTestId('tile-open')).toHaveTextContent('true');
        await waitFor(() => expect(document.activeElement?.id).toBe('test-proposal-editor'));
        expect(screen.getByTestId('legal-template-reader')).toHaveTextContent('Muster-Impressum der Plattform');
        await userEvent.click(screen.getByRole('button', { name: 'toggle tile' }));
        expect(screen.getByTestId('tile-open')).toHaveTextContent('false');
        expect(screen.queryByRole('button', { name: 'legal.proposal.preview' })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'toggle tile' }));
        expect(screen.getByTestId('legal-template-reader')).toBeInTheDocument();
    });

    it('does not offer to dismiss the template to a read-only user', async () => {
        render(<ClosedTile readOnly />);
        await screen.findByRole('button', { name: 'legal.proposal.preview' });
        expect(screen.queryByRole('button', { name: 'legal.help.snackbar.dismiss' })).not.toBeInTheDocument();
    });
});
