import type { Meta, StoryObj } from '@storybook/react-vite';
// eslint-disable-next-line import/no-unresolved -- exports-map subpath resolves in Storybook/Vite
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { walkThroughTileHelp } from '../../../../TileHelp/tileHelpStory.matrix';
import { fillContrast } from '../../../../../utils/storybook/legibleText';
import { expectLegalEditorContrast, LEGAL_CONTRAST_GLOBALS } from '../../../../../utils/storybook/legalReaderContrast';
import { DataProcessingAgreementCard } from './index';
import { LONG_DPA_HTML } from '../../../../DpaLegalForm/dpaStoryText';

const meta = {
    title: 'Settings/Einstellungen/Rechtliches/DataProcessingAgreementCard',
    id: 'organisms-legal-dataprocessingagreementcard',
    component: DataProcessingAgreementCard,
    parameters: { layout: 'padded' },
    // Storybook has no JWT, so the role for the help texts is pinned explicitly.
    args: { onPublish: () => undefined, helpRole: 'platform' },
} satisfies Meta<typeof DataProcessingAgreementCard>;

export default meta;
type Story = StoryObj<typeof meta>;

// Each version carries its COMPLETE stored map — the card picks the active language
// (the May version was never translated, so English falls back to its German text).
const versions = [
    {
        id: '2026-07-13T10:22',
        label: '13. Jul 2026 – 10:22 (aktuell)',
        content: JSON.stringify({
            de:
                '<h1>Vertragsunterlagen</h1>' +
                '<p>Aktuelle Fassung. Weisungsbindung, Vertraulichkeit, TOMs, Löschung/Rückgabe.</p>',
            en:
                '<h1>Contract documents</h1>' +
                '<p>Current version. Instruction binding, confidentiality, TOMs, deletion/return.</p>',
        }),
    },
    {
        id: '2026-05-02T09:00',
        label: '2. Mai 2026 – 09:00',
        content: JSON.stringify({
            de: '<h1>Vertragsunterlagen</h1><p>Ältere Fassung vom Mai 2026.</p>',
        }),
    },
];

/**
 * Saved versions are browsable via the editor's version select (top right): picking one
 * shows it read-only with a banner; "restore" copies its text into the current draft.
 */
export const WithHistory: Story = {
    args: {
        initialContentByLanguage: {
            de: '<h1>Vertragsunterlagen</h1><p>Aktueller Entwurf, bereit zum Veröffentlichen …</p>',
            en: '<h1>Contract documents</h1><p>Current draft, ready to publish …</p>',
        },
        languages: ['de', 'en'],
        defaultLanguage: 'de',
        versions,
    },
};

const editorContrast = (globals: Story['globals']): Story => ({
    ...WithHistory,
    globals,
    args: {
        ...WithHistory.args,
        initialContentByLanguage: {
            ...WithHistory.args?.initialContentByLanguage,
            de:
                '<h1>Vertragsunterlagen</h1>' +
                '<p><mark data-color="#fff176" style="background-color: #fff176; color: inherit">Aktueller Entwurf</mark></p>',
        },
    },
    play: async ({ canvasElement }) => {
        const editor = await within(canvasElement).findByTestId('m3-editor');
        const editorScope = within(editor);
        await expect(editorScope.getByTestId('m3-toolbar')).toBeVisible();
        await expect(
            editorScope.getByTestId('m3-editor-surface').querySelector('[contenteditable="true"]'),
        ).toBeTruthy();
        const bold = editorScope.getByRole('button', { name: /^(Fett|Bold)$/ });
        await userEvent.click(bold);
        await expect(bold).toHaveAttribute('aria-pressed', 'true');
        await waitFor(() => expect(fillContrast(bold)).toBeGreaterThanOrEqual(3));
        await expectLegalEditorContrast(editor);
        await userEvent.click(bold);
    },
});

export const EditorLightHighContrast = editorContrast(LEGAL_CONTRAST_GLOBALS.lightHigh);
export const EditorDarkHighContrast = editorContrast(LEGAL_CONTRAST_GLOBALS.darkHigh);
export const EditorBlueDark = editorContrast(LEGAL_CONTRAST_GLOBALS.blueDark);
export const EditorYellowDark = editorContrast(LEGAL_CONTRAST_GLOBALS.yellowDark);

export const FirstPublish: Story = {
    args: {
        initialContentByLanguage: {},
        languages: ['de'],
        versions: [],
    },
};

/**
 * Language selector with status labels: German is the source ("Deutsch (Original)"),
 * English was machine-translated ("Englisch (maschinell übersetzt)" — from its `__meta`
 * entry). The publish button opens the translate-on-publish modal (mocked translate call).
 */
export const WithMachineTranslatedLanguage: Story = {
    args: {
        initialContentByLanguage: {
            de: '<h1>Vertragsunterlagen</h1><p>Deutscher Originaltext …</p>',
            en: '<h1>Contract documents</h1><p>Machine-translated English text …</p>',
            en__meta: '{"mt":true,"src":"de","at":"2026-07-01T10:00:00Z"}',
        },
        languages: ['de', 'en', 'fr'],
        defaultLanguage: 'de',
        versions: [],
        onTranslate: async ({ targetLangs }) => ({
            translations: Object.fromEntries(
                targetLangs.map((lang) => [lang, { content: `<p>[${lang}] machine translation …</p>` }]),
            ),
            provider: 'openrouter',
            model: 'demo',
        }),
    },
};

export const ReadOnly: Story = {
    args: {
        initialContentByLanguage: {
            de: '<h1>Vertragsunterlagen</h1><p>Veröffentlichte Fassung — auf Träger-Ebene verwaltet.</p>',
            en: '<h1>Contract documents</h1><p>Published version — managed at tenant level.</p>',
        },
        languages: ['de', 'en'],
        defaultLanguage: 'de',
        versions,
        readOnly: true,
    },
};

/**
 * The draft action (ORISO-Admin#708): "Entwurf bearbeiten" sits next to
 * "Veröffentlichen" so unfinished wording can be parked without stamping a new
 * published DPA version that every tenant would have to sign again.
 */
export const WithDraftAction: Story = {
    args: {
        initialContentByLanguage: {
            de: '<h1>Vertragsunterlagen</h1><p>Halbfertiger Text, noch nicht zum Veröffentlichen …</p>',
        },
        languages: ['de'],
        defaultLanguage: 'de',
        versions,
        onSaveDraft: () => undefined,
        onDiscardDraft: () => undefined,
    },
};

/** A restored draft: the notice names the save time and that it is device-local. */
export const WithRestoredDraft: Story = {
    args: {
        ...WithDraftAction.args,
        draftSavedAt: '2026-08-12T08:30:00.000Z',
    },
};

/** A newer version was published after the draft was saved — publishing would overwrite it. */
export const WithStaleDraft: Story = {
    args: {
        ...WithRestoredDraft.args,
        draftStale: true,
    },
};

export const HelpSlideshow: Story = {
    ...WithHistory,
    play: async ({ canvasElement }) => walkThroughTileHelp(canvasElement, 4),
};

/** Published document stays readable when a later publication fails. */
export const FehlerBeimVeroeffentlichen: Story = {
    args: {
        ...WithHistory.args,
        initialContentByLanguage: {
            de: LONG_DPA_HTML.replace('<h1>Vertragsunterlagen</h1>', '<h1>Auftragsverarbeitungsvertrag</h1>'),
        },
        collapsible: true,
        defaultOpen: true,
        errorMessage: 'Die neue Fassung konnte nicht veröffentlicht werden. Ihr Entwurf bleibt erhalten.',
    },
};
