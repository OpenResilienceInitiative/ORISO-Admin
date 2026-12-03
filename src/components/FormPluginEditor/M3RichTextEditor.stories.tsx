import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- SB10 subpath export, invisible to the eslint import resolver
import { expect, userEvent, waitFor, within } from 'storybook/test';
import Tune from '@mui/icons-material/Tune';
import { TemplateSplitButton } from '../PlaceholderTemplate';
import { legalTextTokensFor, PlaceholderTokenDef } from '../PlaceholderTemplate/placeholderTokens';
import { EditorHintSnackbar } from './EditorHintSnackbar';
import { EditorSnackbarQueue } from './EditorSnackbarQueue';
import { ensureHeadingAnchorIds } from './headingAnchors';
import { M3RichTextEditor } from './M3RichTextEditor';
import { SplitDropdown } from './SplitDropdown';

// MUI Material 3 "Tip Tap Editor Module" (Figma Admin.ORISO 1:34903).
const meta = {
    title: 'Organisms/M3 Rich Text Editor',
    component: M3RichTextEditor,
    parameters: {
        layout: 'centered',
        design: {
            type: 'figma',
            url: 'https://www.figma.com/design/QfsgojtHQzBjbzU3Im9Cet/Admin.ORISO?node-id=1-34903',
        },
    },
    // The red footer actions only render when handlers are wired — stub them so
    // the stories show the complete Figma design.
    args: {
        onPublish: () => undefined,
        onSaveDraft: () => undefined,
    },
} satisfies Meta<typeof M3RichTextEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

const ControlledEditor = (args: Parameters<typeof M3RichTextEditor>[0]) => {
    const [value, setValue] = useState(args.value ?? '');
    const [language, setLanguage] = useState(args.language ?? 'de');
    return (
        <M3RichTextEditor
            {...args}
            value={value}
            onChange={setValue}
            language={language}
            onLanguageChange={setLanguage}
        />
    );
};

export const Imprint: Story = {
    render: (args) => <ControlledEditor {...args} />,
    args: {
        title: 'Impressum',
        placeholder: 'Fügen Sie hier Ihr Impressum ein.',
        value: '<p>Willkommen bei <strong>ORISO</strong>.</p><p>Bitte beachten Sie unsere <em>Hinweise</em>.</p>',
        languages: [
            { value: 'de', label: 'Deutsch' },
            { value: 'en', label: 'Englisch' },
            { value: 'fr', label: 'Französisch' },
        ],
        language: 'de',
        versionLabel: 'Latest Version',
    },
};

/** Shared legal editor: one persistent footer action switches from editing to saving. */
export const EditSaveMobile: Story = {
    render: (args) => <ControlledEditor {...args} />,
    args: {
        title: 'Impressum',
        value: '<p>Träger Nordlicht e. V.</p>',
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
    decorators: [
        (Story) => (
            <div style={{ width: 'min(375px, calc(100vw - 32px))' }}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const edit = canvas.getByRole('button', { name: /Bearbeiten|Edit/ });
        await expect(edit).toHaveAttribute('aria-pressed', 'false');
        await userEvent.click(edit);
        await expect(edit).toHaveAttribute('aria-pressed', 'true');
        await userEvent.type(canvas.getByRole('textbox', { name: 'Impressum' }), ' Zusatz');
        await expect(canvas.getByRole('button', { name: /Speichern|Save/ })).toBeVisible();
    },
};

export const EditSaveDesktop: Story = {
    ...EditSaveMobile,
    decorators: [
        (Story) => (
            <div style={{ width: 'min(800px, calc(100vw - 32px))' }}>
                <Story />
            </div>
        ),
    ],
};

export const GDPR: Story = {
    render: (args) => <ControlledEditor {...args} />,
    args: {
        title: 'Datenschutz',
        placeholder: 'Fügen Sie hier die Datenschutzerklärung ein.',
        value: '',
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
};

const toEditorTokens = (tokens: PlaceholderTokenDef[]) =>
    tokens.map((token) => ({ key: token.key, label: token.labelFallback, sample: token.sample }));

/**
 * Admin#1067: the placeholders sit behind one toolbar button ("Platzhalter einfügen") instead of a
 * chip row above the text. Träger / Beratungsstelle Datenschutz: incl. the inherited DPO.
 */
export const PlaceholderMenu: Story = {
    render: (args) => <ControlledEditor {...args} />,
    args: {
        title: 'Datenschutz',
        value: '<p>Verantwortlich ist die {{Beratungsstelle}}, {{Adresse}}.</p><p>Datenschutzbeauftragte:r: </p>',
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
        textTokens: toEditorTokens(legalTextTokensFor('privacy', 'traeger')),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: /Bearbeiten|Edit/ }));
        await expect(canvas.queryByTestId('m3-editor-token-row')).toBeNull();
        await userEvent.click(await canvas.findByRole('button', { name: 'Platzhalter einfügen' }));
        const menu = await within(canvasElement.ownerDocument.body).findByRole('menu');
        // The MUI menu grows in; wait for the end of the transition before asserting visibility.
        await waitFor(() => expect(within(menu).getByText('Datenschutzbeauftragte:r')).toBeVisible());
    },
};

/** Platform Datenschutz card: only the platform-labelled DPO, never the inherited one. */
export const PlaceholderMenuPlatform: Story = {
    ...PlaceholderMenu,
    args: {
        ...PlaceholderMenu.args,
        textTokens: toEditorTokens(legalTextTokensFor('privacy', 'platform')),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: /Bearbeiten|Edit/ }));
        await userEvent.click(await canvas.findByRole('button', { name: 'Platzhalter einfügen' }));
        const menu = await within(canvasElement.ownerDocument.body).findByRole('menu');
        await waitFor(() =>
            expect(within(menu).getByText(/zuständig für die Plattform, nicht für Beratungsstellen/)).toBeVisible(),
        );
    },
};

// A missing tenant history endpoint must not imply that the current text was
// never published. Editing and the separate draft/publish actions stay usable.
export const TenantHistoryUnavailable: Story = {
    ...Imprint,
    args: {
        ...Imprint.args,
        versionHistoryState: 'unsupported',
        versionHistoryStatusLabel: 'Versionsverlauf für diesen Träger ist noch nicht verfügbar.',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('status')).toHaveTextContent(
            'Versionsverlauf für diesen Träger ist noch nicht verfügbar.',
        );
    },
};

export const TenantHistoryUnavailableEnglish: Story = {
    ...TenantHistoryUnavailable,
    args: {
        ...TenantHistoryUnavailable.args,
        title: 'Imprint',
        value: '<p>The currently published imprint remains editable.</p>',
        versionHistoryStatusLabel: 'Version history is not available for this tenant yet.',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.getByRole('status')).toHaveTextContent(
            'Version history is not available for this tenant yet.',
        );
    },
};

const anchoredContent =
    '<h2>Geltungsbereich</h2><p>Dieser Vertrag regelt die Auftragsverarbeitung. ' +
    'Siehe auch den Abschnitt <a href="#pflichten-des-auftragnehmers">Pflichten</a>.</p>' +
    '<h2>Pflichten des Auftragnehmers</h2><p>Weisungsbindung, Vertraulichkeit, TOMs.</p>' +
    '<h2>Unterauftragsverhältnisse</h2><p>Nur mit vorheriger Genehmigung.</p>';

// Standard anchor navigation: headings get persistent ids, the horizontal
// chip row above the editor jumps to them, selected text can be linked to an
// anchor via the bubble menu.
export const WithAnchorNavigation: Story = {
    render: (args) => <ControlledEditor {...args} />,
    args: {
        title: 'Auftragsdaten Verabeitungsvertrag',
        value: ensureHeadingAnchorIds(anchoredContent),
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await waitFor(() => {
            expect(canvas.getByRole('navigation')).toBeInTheDocument();
            expect(canvas.getAllByText('Geltungsbereich').length).toBeGreaterThan(0);
        });

        await userEvent.click(canvas.getByRole('button', { name: /Bearbeiten|Edit/ }));
        const editor = await canvas.findByRole('textbox');
        const paragraph = editor.querySelector('p');
        const text = paragraph?.firstChild;
        if (!paragraph || !text) throw new Error('Missing anchored editor paragraph');

        // "Bearbeiten" flips the editor to editable in an effect, and the anchor bubble menu registers its
        // plugin in an effect too. Select only once the editor is editable.
        await waitFor(() => expect(editor).toHaveAttribute('contenteditable', 'true'));
        const linkName = /Mit Abschnitt verknüpfen|Link to section/;
        // The bubble menu shows once ProseMirror has read the selection (debounced by its 150ms
        // `updateDelay`) and hides when the editor loses focus. In the merge queue's full inventory another
        // story can take focus, so (re)focus and (re)select until the menu is there. The interval is longer
        // than the debounce, so a retry never cancels a pending show.
        await waitFor(
            () => {
                if (!canvas.queryByRole('button', { name: linkName })) {
                    editor.focus();
                    document.getSelection()?.setBaseAndExtent(text, 0, text, 'Dieser Vertrag'.length);
                }
                expect(canvas.getByRole('button', { name: linkName })).toBeVisible();
            },
            { timeout: 5000, interval: 400 },
        );
        const linkToSection = canvas.getByRole('button', { name: linkName });
        await userEvent.click(linkToSection);
        await userEvent.click(await canvas.findByRole('menuitem', { name: 'Unterauftragsverhältnisse' }));

        await waitFor(() => {
            expect(within(paragraph).getByRole('link', { name: 'Dieser Vertrag' })).toHaveAttribute(
                'href',
                '#unterauftragsverhaltnisse',
            );
        });
    },
};

// Narrow container: the anchor chip row stays on ONE line and scrolls
// horizontally, same pattern as the toolbar and the segmented tabs.
export const AnchorRowNarrowOverflow: Story = {
    render: (args) => <ControlledEditor {...args} />,
    args: {
        title: 'Datenschutz',
        value: anchoredContent,
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
    decorators: [
        (Story) => (
            <div style={{ width: 375 }}>
                <Story />
            </div>
        ),
    ],
};

// The owner's caret trap (2026-08-19): a document that ends with a heading
// left ~184px of empty editor surface in which EVERY click put the caret into
// the heading — typing produced giant heading text. Contract under test
// (Word's click-and-type): clicking the empty space below a final heading
// creates a body paragraph and the caret lands in it (trailingParagraph.ts).
// This play function runs against the real browser layout — jsdom has none.
export const CaretBelowHeadingLandsInBodyText: Story = {
    render: (args) => <ControlledEditor {...args} />,
    args: {
        title: 'Datenschutz',
        value: '<h1>Datenschutzerklärung</h1>',
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
    play: async ({ canvasElement }) => {
        await userEvent.click(within(canvasElement).getByRole('button', { name: /Bearbeiten|Edit/ }));
        const editorNode = await waitFor(() => {
            const node = canvasElement.querySelector<HTMLElement>('.ProseMirror');
            expect(node).not.toBeNull();
            return node!;
        });

        // Click into the dead space between the heading's bottom and the
        // editor surface's bottom (its min-height keeps that area open).
        // `caretRangeFromPoint` is the browser's OWN hit-testing — the same
        // resolution a native click performs. Before the fix it resolved
        // every point in this area into the heading (measured 2026-08-19).
        const heading = editorNode.querySelector('h1')!;
        const headingRect = heading.getBoundingClientRect();
        const surfaceRect = editorNode.getBoundingClientRect();
        const clientX = surfaceRect.left + 24;
        const clientY = headingRect.bottom + (surfaceRect.bottom - headingRect.bottom) / 2;
        // Entering edit mode alone must not mutate a loaded document. The
        // first click below its final heading creates the body paragraph.
        await userEvent.pointer({ target: editorNode, coords: { clientX, clientY }, keys: '[MouseLeft]' });
        await waitFor(() => expect(editorNode.querySelector('h1 + p')).not.toBeNull());
        const caretRange = document.caretRangeFromPoint(clientX, clientY);
        expect(caretRange).not.toBeNull();

        editorNode.focus();
        const selection = document.getSelection()!;
        selection.removeAllRanges();
        selection.addRange(caretRange!);

        // The caret must sit in a body paragraph AFTER the heading, never in
        // the heading itself.
        await waitFor(() => {
            const anchor = document.getSelection()?.anchorNode;
            expect(anchor).toBeTruthy();
            const block = anchor instanceof Element ? anchor : anchor?.parentElement;
            expect(block?.closest('p')).toBeTruthy();
            expect(block?.closest('h1')).toBeFalsy();
        });

        // Typing there produces body text and leaves the heading untouched.
        document.execCommand('insertText', false, 'Absatztext.');
        await waitFor(() => {
            expect(editorNode.querySelector('h1 + p')?.textContent).toBe('Absatztext.');
            expect(editorNode.querySelector('h1')?.textContent).toBe('Datenschutzerklärung');
        });
    },
};

const ResponsiveHintEditor = (args: Parameters<typeof M3RichTextEditor>[0]) => {
    const [visible, setVisible] = useState(true);
    return (
        <ControlledEditor
            {...args}
            snackbarSlot={
                visible ? (
                    <EditorHintSnackbar
                        text="Bitte veröffentlichen Sie zuerst den Vertrag."
                        onClose={() => setVisible(false)}
                        onDismiss={() => setVisible(false)}
                    />
                ) : undefined
            }
        />
    );
};

const StackedNoticeEditor = (args: Parameters<typeof M3RichTextEditor>[0]) => {
    const [closed, setClosed] = useState<string[]>([]);
    const [preview, setPreview] = useState(false);
    const hide = (key: string) => setClosed((current) => [...current, key]);
    return (
        <ControlledEditor
            {...args}
            snackbarSlot={
                <EditorSnackbarQueue
                    items={[
                        !closed.includes('template') && {
                            key: 'template',
                            node: (
                                <EditorHintSnackbar
                                    layout="long"
                                    text="Eine neue Vorlage des Plattformbetreibers liegt vor. Ihr Entwurf bleibt erhalten, bis Sie die Vorlage übernehmen."
                                    onClose={() => hide('template')}
                                    closeLabel="Vorlagenhinweis schließen"
                                    onDismiss={() => hide('template')}
                                    secondaryAction={{
                                        label: 'Vergleichsansicht öffnen',
                                        onClick: () => setPreview(true),
                                    }}
                                />
                            ),
                        },
                        !closed.includes('success') && {
                            key: 'success',
                            node: (
                                <EditorHintSnackbar
                                    layout="long"
                                    tone="success"
                                    text="Die Vertragsunterlagen wurden bestätigt. Beratungsstellen können jetzt angelegt werden."
                                    onClose={() => hide('success')}
                                    closeLabel="Erfolgshinweis schließen"
                                    onDismiss={() => hide('success')}
                                />
                            ),
                        },
                    ]}
                />
            }
            comparison={{
                title: 'Vorlage des Plattformbetreibers',
                html: '<h2>Muster-Impressum</h2><p>Angaben gemäß § 5 DDG.</p>',
                open: preview,
                onOpenChange: setPreview,
            }}
        />
    );
};

/** Multiple editor-local notices, with preview and per-publication dismissal. */
export const StackedTemplateNotices: Story = {
    render: (args) => <StackedNoticeEditor {...args} />,
    decorators: [
        (Story) => (
            <div style={{ width: 'min(800px, calc(100vw - 32px))' }}>
                <Story />
            </div>
        ),
    ],
    args: {
        title: 'Impressum',
        value: '<p>Das aktuelle Impressum bleibt erhalten.</p>',
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
        readOnly: true,
    },
};

/** Two actions in a half-width legal editor. */
export const StackedTemplateNoticesSplit: Story = {
    ...StackedTemplateNotices,
    decorators: [
        (Story) => (
            <div style={{ width: 'min(390px, calc(100vw - 32px))' }}>
                <Story />
            </div>
        ),
    ],
};

/** Two actions at the smallest supported editor width. */
export const StackedTemplateNoticesMobile: Story = {
    ...StackedTemplateNotices,
    decorators: [
        (Story) => (
            <div style={{ width: 'min(320px, calc(100vw - 32px))' }}>
                <Story />
            </div>
        ),
    ],
};

const SingleLongNoticeEditor = (args: Parameters<typeof M3RichTextEditor>[0]) => {
    const [closed, setClosed] = useState(false);
    return (
        <ControlledEditor
            {...args}
            snackbarSlot={
                closed ? undefined : (
                    <EditorHintSnackbar
                        layout="long"
                        text="Für Ihren Träger liegt eine neue rechtliche Vorlage vor. Ihr vorhandener Entwurf bleibt erhalten, bis Sie die Vorlage ausdrücklich übernehmen."
                        onClose={() => setClosed(true)}
                        onDismiss={() => setClosed(true)}
                        actionLabel="Vorlage ansehen"
                        closeLabel="Hinweis schließen"
                    />
                )
            }
        />
    );
};

/** Figma 53977:34280: long text, one action and a 48px close affordance. */
export const LongActionSnackbar: Story = {
    render: (args) => <SingleLongNoticeEditor {...args} />,
    decorators: [
        (Story) => (
            <div style={{ width: 'min(800px, calc(100vw - 32px))' }}>
                <Story />
            </div>
        ),
    ],
    args: {
        title: 'Impressum',
        value: '<p>Der vorhandene Entwurf bleibt erhalten.</p>',
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
        readOnly: true,
    },
};

/** One action at phone width. */
export const LongActionSnackbarMobile: Story = {
    ...LongActionSnackbar,
    decorators: [
        (Story) => (
            <div style={{ width: 'min(390px, calc(100vw - 32px))' }}>
                <Story />
            </div>
        ),
    ],
};

/** Long errors remain pink and use the 48px close target without an action. */
export const LongErrorSnackbar: Story = {
    render: (args) => (
        <ControlledEditor
            {...args}
            snackbarSlot={
                <EditorHintSnackbar
                    layout="long"
                    tone="error"
                    text="Nicht veröffentlicht: Der Entwurf konnte vorher nicht gespeichert werden. Online bleibt die bisherige Fassung, Ihre Änderungen bleiben im Editor."
                    onClose={() => undefined}
                    closeLabel="Fehlerhinweis schließen"
                />
            }
        />
    ),
    decorators: [
        (Story) => (
            <div style={{ width: 'min(390px, calc(100vw - 32px))' }}>
                <Story />
            </div>
        ),
    ],
    args: {
        title: 'Impressum',
        value: '<p>Der vorhandene Entwurf bleibt erhalten.</p>',
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
        readOnly: true,
    },
};

/** One M3 editor instance with a compact read-only reference inside its surface. */
export const InlineTemplateComparison: Story = {
    render: (args) => <ControlledEditor {...args} />,
    args: {
        title: 'Impressum für Beratungsstellen',
        value: '<h2>Mein Entwurf</h2><p>Träger Nordlicht e. V., Kiel.</p>',
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
        comparison: {
            title: 'Vorlage des Plattformbetreibers',
            html: '<h2>Muster-Impressum</h2><p>Angaben gemäß § 5 DDG.</p><h3>Kontakt</h3><p>Telefon: [Nummer]</p>',
            detail: 'Gesendet am 25.09.2026 · Vorlage nur lesen und kopieren',
            language: 'de',
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: 'Bearbeiten' }));
        await userEvent.click(canvas.getByRole('button', { name: 'Vorlage vergleichen' }));
        await expect(
            canvas.getByRole('complementary', { name: 'Vorlage des Plattformbetreibers' }),
        ).toBeInTheDocument();
        await expect(canvas.getAllByRole('textbox')).toHaveLength(1);
        const reference = canvas.getByRole('complementary', { name: 'Vorlage des Plattformbetreibers' });
        const maximize = within(reference).getByRole('button', { name: 'Vorlage im Vollbild ansehen' });
        await userEvent.click(maximize);
        const page = within(canvasElement.ownerDocument.body);
        const dialog = await page.findByRole('dialog', { name: 'Vorlage des Plattformbetreibers' });
        await expect(within(dialog).getByRole('region', { name: 'Vorlage des Plattformbetreibers' })).toHaveTextContent(
            'Telefon: [Nummer]',
        );
        await expect(within(dialog).queryByRole('textbox')).toBeNull();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Vollbild schließen' }));
        await waitFor(() => expect(page.queryByRole('dialog', { name: 'Vorlage des Plattformbetreibers' })).toBeNull());
        await waitFor(() => expect(maximize).toHaveFocus());
        await expect(canvas.getByRole('textbox')).toHaveTextContent('Mein Entwurf');
        await userEvent.click(
            within(canvas.getByRole('complementary', { name: 'Vorlage des Plattformbetreibers' })).getByRole('button', {
                name: 'Vergleichsansicht schließen',
            }),
        );
        await expect(canvas.queryByRole('complementary')).toBeNull();
    },
};

const highlightedText = [
    ['#FFF176', 'Gelb'],
    ['#b9f6ca', 'Grün'],
    ['#b3e5fc', 'Blau'],
    ['#f8bbd0', 'Rosa'],
    ['#ffcc80', 'Orange'],
    ['#303031', 'Importierte dunkle Markierung'],
];
const highlightHtml = `<p>${highlightedText
    .map(
        ([color, text]) => `<mark data-color="${color}" style="background-color:${color};color:inherit">${text}</mark>`,
    )
    .join(' ')}</p>`;

export const ImportedHighlightsInDarkMode: Story = {
    ...InlineTemplateComparison,
    globals: { scheme: 'dark' },
    args: {
        ...InlineTemplateComparison.args,
        value: highlightHtml,
        comparison: { ...InlineTemplateComparison.args!.comparison!, html: highlightHtml },
    },
    play: async ({ canvasElement, userEvent: user }) => {
        const page = within(canvasElement);
        await user.click(page.getByRole('button', { name: 'Bearbeiten' }));
        await user.click(page.getByRole('button', { name: 'Vorlage vergleichen' }));
        const views = [
            page.getByRole('textbox'),
            page.getByRole('complementary', { name: 'Vorlage des Plattformbetreibers' }),
        ];
        await Promise.all(
            views.map(async (view) => {
                const content = within(view);
                await Promise.all(
                    highlightedText
                        .slice(0, -1)
                        .map(([, pastel]) =>
                            expect(content.getByText(pastel)).toHaveStyle({ color: 'rgb(27, 27, 28)' }),
                        ),
                );
                const imported = content.getByText('Importierte dunkle Markierung');
                await expect(imported).toBeVisible();
                await expect(imported).toHaveStyle({ color: getComputedStyle(imported.parentElement!).color });
            }),
        );
    },
};

/** Full received text in the shared modal layer, including at phone width. */
export const TemplateFullscreen: Story = {
    ...InlineTemplateComparison,
    args: {
        ...InlineTemplateComparison.args,
        comparison: {
            ...InlineTemplateComparison.args!.comparison!,
            html: `<h2>Muster-Impressum</h2>${Array.from(
                { length: 16 },
                (_, index) => `<p>Abschnitt ${index + 1}: Vollständige Vorlage zum Lesen und Kopieren.</p>`,
            ).join('')}<p>Letzter Absatz der Vorlage.</p>`,
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: 'Vorlage vergleichen' }));
        await userEvent.click(canvas.getByRole('button', { name: 'Vorlage im Vollbild ansehen' }));
        const dialog = await within(canvasElement.ownerDocument.body).findByRole('dialog', {
            name: 'Vorlage des Plattformbetreibers',
        });
        await expect(within(dialog).getByRole('region', { name: 'Vorlage des Plattformbetreibers' })).toHaveTextContent(
            'Letzter Absatz der Vorlage.',
        );
        await expect(within(dialog).queryByRole('textbox')).toBeNull();
    },
};

const EditorErrorExample = (args: Parameters<typeof M3RichTextEditor>[0]) => {
    const [closed, setClosed] = useState<string[]>([]);
    return (
        <ControlledEditor
            {...args}
            snackbarSlot={
                <EditorSnackbarQueue
                    items={[
                        !closed.includes('save') && {
                            key: 'save',
                            node: (
                                <EditorHintSnackbar
                                    tone="error"
                                    text="Nicht veröffentlicht: Der Entwurf konnte vorher nicht gespeichert werden. Online bleibt die bisherige Fassung; Ihre Änderungen bleiben im Editor."
                                    onClose={() => setClosed((current) => [...current, 'save'])}
                                    closeLabel="Speicherfehler schließen"
                                />
                            ),
                        },
                        !closed.includes('history') && {
                            key: 'history',
                            node: (
                                <EditorHintSnackbar
                                    tone="error"
                                    text="Versionsverlauf konnte nicht geladen werden. Ältere Fassungen sind gerade nicht abrufbar; der aktuelle Text bleibt bearbeitbar."
                                    onClose={() => setClosed((current) => [...current, 'history'])}
                                    closeLabel="Verlaufsfehler schließen"
                                />
                            ),
                        },
                    ]}
                />
            }
        />
    );
};

/** Both errors stay inside their editor, with the pink M3 error tone. */
export const EditorErrorSnackbars: Story = {
    render: (args) => <EditorErrorExample {...args} />,
    args: {
        title: 'Datenschutzerklärung der Beratungsstelle',
        value: '<p>Dieser Entwurf bleibt nach einem fehlgeschlagenen Speichern im Editor.</p>',
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
};

// Browser-level regression coverage for the narrow layout: the notice is a pop-up outside the editor
// (no layout row, no shift), the chapter navigation remains available, and the first function-bar
// control starts inside the viewport.
export const ResponsiveHintAndFunctionBar: Story = {
    render: (args) => <ResponsiveHintEditor {...args} />,
    args: {
        title: 'Datenschutz',
        value: anchoredContent,
        languages: [
            { value: 'de', label: 'Deutsch' },
            { value: 'en', label: 'Englisch' },
        ],
        language: 'de',
    },
    decorators: [
        (Story) => (
            <div style={{ width: 375 }}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const body = within(canvasElement.ownerDocument.body);
        // The hint is a pop-up on the shared channel: it overlays the screen corner, outside the
        // editor, and reserves no row in the layout.
        const popup = await body.findByTestId('snackbar');
        await expect(canvasElement.contains(popup)).toBe(false);
        await expect(canvas.queryByRole('region', { name: 'Hinweise zum Editor' })).not.toBeInTheDocument();

        const scrollContainer = canvasElement.querySelector<HTMLElement>('[class*="editorContentScroll"]');
        expect(scrollContainer).not.toBeNull();
        expect(canvas.getByRole('navigation')).toBeVisible();

        const languageControl = canvas.getByTitle('Sprache wählen');
        expect(languageControl.getBoundingClientRect().left).toBeGreaterThanOrEqual(
            canvasElement.getBoundingClientRect().left,
        );

        // The editor does not move when the pop-up goes away.
        const before = scrollContainer!.getBoundingClientRect().height;
        await userEvent.click(within(popup).getByRole('button', { name: 'Meldung schließen' }));
        await waitFor(() => expect(body.queryByTestId('snackbar')).not.toBeInTheDocument());
        expect(scrollContainer!.getBoundingClientRect().height).toBe(before);
    },
};

// Read-only: chips have no "x", clicking one marks it with a checkmark, and
// in-text #anchor links scroll inside the card instead of navigating.
export const ReadOnlyWithAnchors: Story = {
    render: (args) => <ControlledEditor {...args} />,
    args: {
        title: 'Auftragsdaten Verabeitungsvertrag',
        value: anchoredContent,
        readOnly: true,
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await waitFor(() => expect(canvas.getByRole('navigation')).toBeInTheDocument());

        const chapterNav = canvas.getByRole('navigation');
        expect(window.getComputedStyle(chapterNav).paddingTop).toBe('16px');
    },
};

// Opt-out state: no anchor row, headings stay untouched.
export const AnchorsDisabled: Story = {
    render: (args) => <ControlledEditor {...args} />,
    args: {
        title: 'Impressum',
        value: anchoredContent,
        enableAnchors: false,
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
};

// Fullscreen mode as a real modal dialog (Figma 1007-27636): white 80% scrim
// with backdrop blur, centered card, round close button at the top right.
export const FullscreenDialog: Story = {
    render: (args) => <ControlledEditor {...args} />,
    parameters: {
        design: {
            type: 'figma',
            url: 'https://www.figma.com/design/QfsgojtHQzBjbzU3Im9Cet/Admin.ORISO?node-id=1007-27636',
        },
    },
    args: {
        title: 'Auftragsdaten Verabeitungsvertrag',
        placeholder: 'Fügen Sie hier die Vertragsunterlagen ein.',
        value: '',
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole('button', { name: /Fenster maximieren/i }));

        // The antd Modal portals to document.body, outside the canvas element.
        const body = within(canvasElement.ownerDocument.body);
        await waitFor(() => {
            expect(body.getByRole('dialog')).toBeInTheDocument();
            expect(body.getByRole('button', { name: 'Vollbild schließen' })).toBeInTheDocument();
        });
    },
};

const dpaVersions = [
    {
        id: '2026-07-01T10:00',
        label: '1. Jul 2026 – 10:22 (aktuell)',
        content: '<h2>Vertragsunterlagen</h2><p>Fassung vom Juli 2026.</p>',
    },
    {
        id: '2026-05-02T09:00',
        label: '2. Mai 2026 – 09:00',
        content: '<h2>Vertragsunterlagen</h2><p>Ältere Fassung vom Mai 2026.</p>',
    },
    {
        id: '2026-01-15T14:30',
        label: '15. Jan 2026 – 14:30',
        content: '<h2>Vertragsunterlagen</h2><p>Erste Fassung vom Januar 2026.</p>',
    },
];

// #268: the version select lists saved versions; picking an older one shows it
// read-only with a restore-as-draft (copy) + back-to-current snackbar.
export const WithVersionSelect: Story = {
    render: (args) => {
        const ControlledWithVersions = (props: Parameters<typeof M3RichTextEditor>[0]) => {
            const [value, setValue] = useState(props.value ?? '');
            return (
                <M3RichTextEditor
                    {...props}
                    value={value}
                    onChange={setValue}
                    onRestoreVersion={(content) => setValue(content)}
                />
            );
        };
        return <ControlledWithVersions {...args} />;
    },
    args: {
        title: 'Auftragsdaten Verabeitungsvertrag',
        value: '<h2>Vertragsunterlagen</h2><p>Aktueller Entwurf.</p>',
        versions: dpaVersions,
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
};

/** Narrow version of the same editor for checking both snackbar actions. */
export const VersionSelectMobile: Story = {
    ...WithVersionSelect,
    args: { ...WithVersionSelect.args, fluid: true },
    decorators: [
        (Story) => (
            <div style={{ width: 'min(390px, calc(100vw - 32px))' }}>
                <Story />
            </div>
        ),
    ],
};

export const VersionSelectMobileNarrowReader: Story = {
    render: (args) => <ControlledEditor {...args} />,
    globals: { viewport: { value: 'mobile1', isRotated: false } },
    args: {
        title: 'Auftragsdaten Verarbeitungsvertrag',
        value: '<h2>Vertragsunterlagen</h2><p>Veröffentlichte Fassung.</p>',
        versions: dpaVersions,
        readOnly: true,
        fluid: true,
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
    decorators: [
        (Story) => (
            <div style={{ width: 'min(320px, calc(100vw - 32px))', height: 568, overflow: 'hidden' }}>
                <Story />
            </div>
        ),
    ],
};

// Read-only card (agency view): versions are browsable but never restorable.
export const VersionSelectReadOnly: Story = {
    render: (args) => <ControlledEditor {...args} />,
    args: {
        title: 'Auftragsdaten Verabeitungsvertrag',
        value: '<h2>Vertragsunterlagen</h2><p>Veröffentlichte Fassung.</p>',
        versions: dpaVersions,
        readOnly: true,
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
    },
};

const consentTemplates = [
    { id: 1, name: 'Vorlage 1' },
    { id: 2, name: 'Vorlage 2' },
];

/**
 * The agency (Fachbereich) data-protection footer in full: language, consent
 * template, topic and version — the four-control bar of the owner's decision of
 * 2026-08-19. Framed at Mobile 390x844, where the bar scrolls horizontally.
 */
const AgencyFooterEditor = (args: Parameters<typeof M3RichTextEditor>[0]) => {
    const [value, setValue] = useState(args.value ?? '');
    const [templateId, setTemplateId] = useState<number | string>(2);
    return (
        <M3RichTextEditor
            {...args}
            value={value}
            onChange={setValue}
            consentSlot={
                <TemplateSplitButton
                    activeTemplateId={templateId}
                    disabled={args.readOnly}
                    templates={consentTemplates}
                    onSelectTemplate={setTemplateId}
                />
            }
            topicSlot={
                <SplitDropdown
                    disabled={args.readOnly}
                    icon={<Tune />}
                    label="Sucht"
                    title="Fachbereich wählen"
                    menu={{
                        selectable: true,
                        selectedKeys: ['sucht'],
                        items: [
                            { key: 'sucht', label: 'Sucht' },
                            { key: 'schulden', label: 'Schulden' },
                        ],
                    }}
                />
            }
        />
    );
};

export const AgencyFooterWithConsentTemplate: Story = {
    render: (args) => <AgencyFooterEditor {...args} />,
    args: {
        title: 'Datenschutzerklärung',
        value: '<h2>Datenschutzerklärung</h2><p>Aktueller Entwurf des Fachbereichs.</p>',
        languages: [
            { value: 'de', label: 'Deutsch' },
            { value: 'en', label: 'Englisch' },
        ],
        language: 'de',
        versions: dpaVersions,
        versionLabel: 'Aktueller Entwurf',
    },
    decorators: [
        (Story) => (
            <div style={{ width: 'min(390px, calc(100vw - 32px))', height: 844, overflow: 'hidden' }}>
                <Story />
            </div>
        ),
    ],
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const bar = await waitFor(() => canvas.getByTestId('m3-editor-function-bar'));

        // Left to right: language, consent template, topic, version.
        const positions = [
            'DE Sprache wählen',
            'Vorlagenmenü öffnen',
            'Sucht Fachbereich wählen',
            'Variante #3 Versionsverlauf',
        ].map((name) => {
            const control = canvas.getByRole('button', { name });
            expect(bar).toContainElement(control);
            return Array.from(bar.children).findIndex((child) => child.contains(control));
        });
        expect(positions).toEqual([...positions].sort((a, b) => a - b));

        // A narrow card inside a wide Storybook viewport still acts like mobile.
        expect(window.getComputedStyle(bar).flexWrap).toBe('nowrap');
        expect(window.getComputedStyle(bar).overflowX).toBe('auto');
        expect(bar.scrollWidth).toBeGreaterThan(bar.clientWidth);
        const next = await waitFor(() => canvas.getByRole('button', { name: 'Weitere Steuerelemente rechts' }));
        await userEvent.click(next);
        await waitFor(() => expect(bar.scrollLeft).toBeGreaterThan(0));
        await userEvent.click(
            await waitFor(() => canvas.getByRole('button', { name: 'Weitere Steuerelemente links' })),
        );
        await waitFor(() => expect(bar.scrollLeft).toBeLessThan(2));
    },
};

// Read-only (no legal-text permission, or an archived version on screen): the
// consent chooser stays VISIBLE and goes inert — hiding it would also hide that
// this level offers templates at all.
export const AgencyFooterReadOnly: Story = {
    render: (args) => <AgencyFooterEditor {...args} />,
    args: {
        title: 'Datenschutzerklärung',
        value: '<h2>Datenschutzerklärung</h2><p>Veröffentlichte Fassung.</p>',
        readOnly: true,
        languages: [{ value: 'de', label: 'Deutsch' }],
        language: 'de',
        versions: dpaVersions,
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const chooser = await waitFor(() => canvas.getByRole('button', { name: 'Vorlagenmenü öffnen' }));
        expect(chooser).toBeVisible();
        expect(chooser).toBeDisabled();
    },
};
