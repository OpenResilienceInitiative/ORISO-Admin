import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent, Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Highlight from '@tiptap/extension-highlight';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import { Dropdown, Modal } from 'antd';
import {
    Close,
    Undo,
    Redo,
    Checklist as ChecklistIcon,
    FormatColorReset,
    FormatListBulleted,
    FormatListNumbered,
    FormatQuote,
    DataObject,
    Code,
    FormatBold,
    FormatItalic,
    StrikethroughS,
    FormatUnderlined,
    BorderColor,
    Link as LinkIcon,
    Superscript as SuperscriptIcon,
    Subscript as SubscriptIcon,
    FormatAlignLeft,
    FormatAlignCenter,
    FormatAlignRight,
    FormatAlignJustify,
    Image as ImageIcon,
    Restore,
    Add,
    Language,
    ArrowDropDown,
    Fingerprint,
    TextFields,
    LocalOffer,
    CompareArrows,
} from '@mui/icons-material';
import { useTranslation } from 'react-i18next';
import DOMPurify from 'dompurify';
import type { MenuProps } from 'antd';
import { M3Button } from '../M3Button';
import { ResolvingImage } from './createResolvingImage';
import {
    CrossReferenceIcon,
    KeyboardArrowDownIcon,
    MaximizeContentIcon,
    MinimizeContentIcon,
    PublishedIcon,
    EditIcon,
    SaveDraftIcon,
    PublishTemplateIcon,
    VersionHistoryIcon,
} from '../CustomIcons/EditorIcons';
import { createImageDropPasteHandlers, useEditorImageUpload } from './useEditorImageUpload';
import { ensureHeadingAnchorIds, HeadingAnchors } from './headingAnchors';
import { TrailingParagraph } from './trailingParagraph';
import { HeadingMenu } from './HeadingMenu';
import { SplitDropdown } from './SplitDropdown';
import { EditorHintSnackbar } from './EditorHintSnackbar';
import { EditorJumpContext } from './EditorJumpContext';
import { EditorSnackbarQueue, editorSnackbarItems } from './EditorSnackbarQueue';
import AnchorChips from './AnchorChips';
import { anchorBubbleOptions, useHeadingAnchorNav } from './useHeadingAnchorNav';
import styles from './M3RichTextEditor.module.scss';

/** A saved, published version the editor can look back at (read-only). */
export type EditorVersion = {
    /** Stable id (the AVV uses its activation timestamp, ADR-021 a surrogate id). */
    id: string;
    /**
     * When this version came into force (ISO). ADR-021 histories key a version by a
     * surrogate id, so the date has to travel separately — feeding an id like `42`
     * to `new Date()` would date the version to the year 2042. Absent for the AVV,
     * whose id IS its activation timestamp.
     */
    publishedAt?: string;
    /** Human label shown in the version menu (e.g. a formatted date). */
    label: string;
    /** The version's HTML content. */
    content: string;
    /** False when content is a preview fallback from another language. */
    restorable?: boolean;
    /**
     * Menu name and detail line for versions that are not "online from … to …" —
     * a sent template was never live, so the published-range wording would be false.
     */
    name?: string;
    detail?: string;
};

/**
 * A titled group in the version menu, e.g. "Impressum (Vorlagen)" above
 * "Impressum (Plattform)" — one menu, one document, two kinds of history.
 */
export type EditorVersionSection = {
    key: string;
    title: string;
    /** Newest first. Ids must be unique across all sections. */
    versions: EditorVersion[];
    /** Said instead of an empty list, so a section never looks broken. */
    emptyLabel?: string;
    /** Last row of the section, with a leading plus ("Neue Vorlage erstellen"). */
    createLabel?: string;
    onCreate?: () => void;
};

export type M3RichTextEditorProps = {
    title?: string;
    /** Header icon component; defaults to the Impressum fingerprint. */
    icon?: React.ElementType;
    value?: string;
    /**
     * Saved versions for the look-back select (newest first). Selecting one shows
     * its content read-only with a restore/back banner; restoring is a copy into
     * the draft (append-only history — the old version is never mutated).
     */
    versions?: EditorVersion[];
    /**
     * Grouped history instead of `versions`: each section gets a small heading,
     * its versions and an optional "create" row. When set, `versions` is ignored.
     */
    versionSections?: EditorVersionSection[];
    /** Whether this owner exposes the version-history collection. */
    versionHistoryState?: 'loading' | 'available' | 'unsupported' | 'unavailable';
    /** Honest status shown when history is loading, unsupported or unavailable. */
    versionHistoryStatusLabel?: string;
    /** Display name of the text in the editor when no history entry is selected. */
    currentVersionLabel?: string;
    /** Called with a version's content when the admin restores it as a new draft (copy). */
    onRestoreVersion?: (content: string) => void;
    /**
     * The version currently being looked at, or `null` for the editable draft.
     * A card whose document has more fields than this editor's body — the DPP and
     * its consent sentence (ADR-021 decision 4) — needs this to switch those fields
     * to the same version, so a look-back never shows an archived policy next to
     * today's consent wording.
     */
    onViewVersionChange?: (versionId: string | null) => void;
    onChange?: (html: string) => void;
    placeholder?: string;
    /**
     * Template placeholders (key -> i18n label key). When present, the toolbar gets a
     * dropdown that inserts the literal `${key}` text at the cursor — the same storage
     * format the legacy legal-text editor used, so old content round-trips identically.
     */
    placeholders?: { [key: string]: string };
    languages?: { value: string; label: string }[];
    language?: string;
    onLanguageChange?: (lng: string) => void;
    versionLabel?: string;
    /** Disables the publish action while a publish request is in flight. */
    publishing?: boolean;
    /**
     * View-only mode: the card is a READER — the content is not editable and
     * the editing affordances (formatting toolbar, publish/draft actions, and
     * a version control with nothing to look back at) are not rendered at all.
     * The fullscreen control stays: reading a long text full-screen is not
     * editing. Note this is NOT the same as the version look-back, which
     * deliberately keeps the toolbar visible but inert (Figma 1261-51137).
     */
    readOnly?: boolean;
    /**
     * Fluid sizing: the card fills its host column instead of the fixed
     * 800x740 admin deck card. For hosts that are not the settings deck —
     * e.g. the public tenant-onboarding DPA step and the DPA blocker (#594).
     *
     * Scrolling: in WRITE mode the card brings no scroll container of its own
     * — the host surface scrolls and the chapter chips stick to the bottom of
     * the card. In READ mode (owner demo 2026-08-19, reversing #594.3) the
     * text scrolls inside its own bounded viewport and the chapter bar stands
     * still below it, so picking a chapter never moves the page.
     */
    fluid?: boolean;
    /**
     * Language of the CONTENT (not the UI), e.g. the legal text's own language.
     * Sets `lang` on the text region so hyphenation works; falls back to the
     * editor's `language` (the language switcher's value).
     */
    contentLanguage?: string;
    /**
     * Drops the card's own icon + title row. For hosts that already carry the
     * same heading right above the card — the DPA blocker states the agreement's
     * name once, centred, and repeating it inside the card was the duplicate
     * title in Figma 1611-27868. `title` is still required: it stays the
     * accessible name of the reading region.
     */
    hideHeader?: boolean;
    /** Visible label for the dedicated fullscreen action. */
    fullscreenLabel?: string;
    /** Pins the named fullscreen action at the end of the formatting toolbar, when present. */
    fullscreenActionPlacement?: 'above-editor' | 'toolbar';
    /**
     * Plain-text mode for fields whose reader cannot show formatting (the Erstantwort chat bubble
     * prints text only): no formatting bar and no fullscreen control, pasted content is reduced to
     * its plain text (line breaks kept as paragraphs), and the bold/italic/underline shortcuts are
     * off. The value is still `<p>…</p>` HTML. Default `false` keeps every other editor unchanged.
     */
    plainText?: boolean;
    /** Replaces the built-in language split button (e.g. the legal MT-aware language select). */
    languageSlot?: React.ReactNode;
    /**
     * "Editor Help Texts" block (info icon + role/state description) rendered
     * directly under the header, before the language row (Figma 1227-17235).
     */
    helpSlot?: React.ReactNode;
    /** Control placed in the corner of the icon + title row, e.g. the tile's explanation button. */
    headerAction?: React.ReactNode;
    /**
     * Dismissible functionality hint rendered below the editor surface. It is
     * deliberately kept in the document flow so it never obscures legal text.
     */
    snackbarSlot?: React.ReactNode;
    /** A read-only reference beside this editor's one editable text surface. */
    comparison?: {
        title: string;
        /** The reference shown when `htmlByLanguage` has nothing for the edited language. */
        html: string;
        language?: string;
        /**
         * The reference per language. When given, the editor shows the entry of the language being
         * edited (`language`), so switching the language switches the reference too (#1724).
         */
        htmlByLanguage?: Record<string, string>;
        /** Shown when `htmlByLanguage` lacks the edited language and `html` stands in for it. */
        fallbackNote?: (shownLanguage: string) => string;
        detail?: React.ReactNode;
        actions?: React.ReactNode;
        open?: boolean;
        onOpenChange?: (open: boolean) => void;
    };
    /**
     * Split button in the bottom function bar between language and topic — the
     * chooser for a template the document's consent sentence is loaded from
     * (ADR-021 decision 4: the consent text is a FIELD of the data-protection
     * policy, so its template belongs to that policy's editor). Named for the
     * role, not the one control that fills it today.
     *
     * Optional and additive: a host that passes nothing gets exactly the bar it
     * had before. The consent chooser is wired on the AGENCY level only (owner
     * decision 2026-08-19); the tenant/platform editor deliberately passes none.
     */
    consentSlot?: React.ReactNode;
    /**
     * Second split button in the bottom function bar (between language and
     * version) — e.g. a topic/department picker (Figma 1261-48667 allows up
     * to three split button fields).
     */
    topicSlot?: React.ReactNode;
    /**
     * Offers the saved draft to the level below as a template (platform → Träger).
     * Rendered as its own footer action directly before Publish, in the same shape,
     * because it is an action on the document — not a view control like the version
     * menu. Publishing a template never makes anything public.
     */
    onPublishTemplate?: () => void;
    /**
     * When set, the template action stays visible but disabled, and this sentence
     * says why (disable, don't hide — the admin should learn what is missing).
     */
    publishTemplateDisabledReason?: string;
    /** Rendered between the toolbar and the editor (e.g. per-field translate button). */
    aboveEditorSlot?: React.ReactNode;
    /**
     * `{{key}}` tokens the backend fills per Beratungsstelle. Offered by the toolbar's
     * "Platzhalter einfügen" menu with a sample value each; a pick inserts the token at the cursor.
     */
    textTokens?: TextToken[];
    /**
     * Replaces the built-in toolbar + editor entirely (e.g. Form-bound TiptapEditors that
     * bring their own toolbar, placeholder plugin and anchor navigation). With an editorSlot
     * the onPublish/onSaveDraft callbacks receive an empty string — the consumer owns the content.
     */
    editorSlot?: React.ReactNode;
    /** Rendered below the action footer (e.g. version history, modals). */
    belowSlot?: React.ReactNode;
    /**
     * Leading control(s) in the publish/draft footer row — e.g. the consent
     * CTA for a DPP card (#862). Sits on the left; Publish / Edit draft stay
     * right-aligned. Also shown in the read-only footer when present.
     */
    actionsLeading?: React.ReactNode;
    /**
     * Status shown in the persistent 68px footer of a read-only card. The row
     * remains present when this is empty so the legal-card raster does not
     * collapse while audit data is loading or unavailable.
     */
    readOnlyFooter?: React.ReactNode;
    /**
     * Anchor navigation (standard, ON by default): headings get persistent
     * `id`s, a horizontal chip row above the editor jumps to them, and
     * selected text can be linked to an anchor via the bubble menu. Only
     * applies to the built-in editor (an `editorSlot` owns its own anchors).
     * Must not change during the editor's lifetime.
     */
    enableAnchors?: boolean;
    /** Replaces "Veröffentlichen", e.g. "Impressum (Plattform) veröffentlichen". */
    publishLabel?: string;
    /** Replaces "Vorlage veröffentlichen". */
    publishTemplateLabel?: string;
    /** Whether the host has unsaved changes. When omitted, the editor tracks its own changes. */
    dirty?: boolean;
    onPublish?: (html: string) => void;
    /** Document-specific label for the draft save action. */
    saveDraftLabel?: string;
    /** Return false when storage failed; the edited draft then stays saveable. */
    onSaveDraft?: (html: string) => void | boolean | Promise<void | boolean>;
};

/** Plain-text mode: paste as text (blank-line-free paragraphs), no formatting shortcuts. */
const plainTextEditorHandlers = (getEditor: () => Editor | null) => ({
    // Dropping rich content is deliberately rejected; normal paste inserts text.
    handleDOMEvents: {
        drop: (_view: unknown, event: DragEvent) => {
            event.preventDefault();
            return true;
        },
    },
    handlePaste: (_view: unknown, event: ClipboardEvent) => {
        const text = event.clipboardData?.getData('text/plain');
        const target = getEditor();
        if (text === undefined || !target) return false;
        const lines = text
            .replace(/\r\n?/g, '\n')
            .split('\n')
            .filter((line) => line.trim() !== '');
        if (lines.length === 0) return true;
        target
            .chain()
            .focus()
            .insertContent(
                lines.length === 1
                    ? { type: 'text', text: lines[0] }
                    : lines.map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] })),
            )
            .run();
        return true;
    },
    handleKeyDown: (_view: unknown, event: KeyboardEvent) => {
        if (event.key === 'Enter' && (event.shiftKey || event.metaKey || event.ctrlKey)) {
            return getEditor()?.chain().focus().splitBlock().run() ?? false;
        }
        return (event.metaKey || event.ctrlKey) && ['b', 'i', 'u'].includes(event.key.toLowerCase());
    },
});

/** Preserve existing line separation when a plain-text value predates the paragraph-only schema. */
const normalizePlainTextBreaks = (html: string): string => {
    if (!/<br\b/i.test(html)) return html;
    const document = new DOMParser().parseFromString(html, 'text/html');
    document.body.querySelectorAll('p').forEach((paragraph) => {
        if (!paragraph.querySelector('br')) return;
        paragraph.querySelectorAll('br').forEach((lineBreak) => lineBreak.replaceWith('\n'));
        const lines = (paragraph.textContent ?? '').split('\n').map((line) => {
            const replacement = document.createElement('p');
            replacement.textContent = line;
            return replacement;
        });
        paragraph.replaceWith(...lines);
    });
    return document.body.innerHTML;
};

const isEmptyHtml = (html: string) => html === '' || html === '<p></p>';

/**
 * Stacking level of the fullscreen reading dialog (#594.9).
 *
 * antd renders every Modal at z-index 1000. Application-level overlays that
 * must outrank *every* popup sit above that — the global DPA blocker
 * (`DpaBlocker/styles.module.scss`, #572) owns 1300 — so a fullscreen dialog
 * opened from inside such an overlay was painted BEHIND an opaque surface and
 * the agreement text simply vanished. The dialog therefore declares a level
 * above every app overlay. This is a property of the shared component, so
 * every consumer is fixed at once, not just the DPA reader.
 */
export const EDITOR_FULLSCREEN_Z_INDEX = 1400;

/**
 * Editing surface: the ProseMirror contenteditable exposes role="textbox"
 * (browser-only) but no accessible name (axe: aria-input-field-name, WCAG
 * 4.1.2) — pin the role and label it with the card title.
 *
 * Reading surface (`readOnly`): there is no contenteditable and therefore no
 * implicit role. Announcing a 60-page contract as a text INPUT would drop
 * screen readers into forms mode, so the element stays plain — the scroll
 * viewport around it carries the labelled `region` instead.
 */
const editorSurfaceAttributes = (readOnly: boolean | undefined, title: string) =>
    readOnly ? { role: 'presentation' } : { 'aria-label': title, role: 'textbox' };

/** Version ids are ISO activation dates (DPA container) — null when they aren't parseable. */
export const parseVersionDate = (id: string): Date | null => {
    const dateOnly = id.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnly) {
        const year = Number(dateOnly[1]);
        const month = Number(dateOnly[2]);
        const day = Number(dateOnly[3]);
        const date = new Date(year, month - 1, day);
        return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
    }
    const date = new Date(id);
    return Number.isNaN(date.getTime()) ? null : date;
};

// Marker palette for the highlight colour menu (soft M3-friendly pastels).
// Labels are resolved via i18n at render time (editor.highlight.<key>).
const HIGHLIGHT_COLORS = [
    { key: 'yellow', color: '#fff176', fallback: 'Yellow' },
    { key: 'green', color: '#b9f6ca', fallback: 'Green' },
    { key: 'blue', color: '#b3e5fc', fallback: 'Blue' },
    { key: 'pink', color: '#f8bbd0', fallback: 'Pink' },
    { key: 'orange', color: '#ffcc80', fallback: 'Orange' },
];

type ToolButtonProps = {
    onClick: () => void;
    active?: boolean;
    disabled?: boolean;
    title: string;
    children: React.ReactNode;
};
const ToolButton = ({ onClick, active, disabled, title, children }: ToolButtonProps) => (
    <button
        type="button"
        className={`${styles.toolBtn} ${active ? styles.active : ''}`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
        disabled={disabled}
        title={title}
        aria-pressed={active}
    >
        {children}
    </button>
);

// One menu row: leading glyph/icon, label, trailing keyboard shortcut.
const MenuRow = ({ glyph, label, hint }: { glyph: React.ReactNode; label: React.ReactNode; hint?: string }) => (
    <span className={styles.menuItemRow}>
        <span className={styles.menuItemGlyph}>{glyph}</span>
        <span className={styles.menuItemLabel}>{label}</span>
        {hint && <span className={styles.menuItemHint}>{hint}</span>}
    </span>
);

type TextToken = { key: string; label: string; sample: string };

/**
 * "Platzhalter einfügen": one toolbar menu instead of a chip row above the text, so the
 * placeholders cost no editor height (ORISO-Admin#1067). antd's menu brings role="menu",
 * arrow-key navigation and Escape.
 */
const TextTokenMenu = ({ editor, tokens, disabled }: { editor: Editor; tokens: TextToken[]; disabled?: boolean }) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const label = t('legal.m3Editor.tokens.button', 'Platzhalter einfügen');
    return (
        <Dropdown
            trigger={['click']}
            disabled={disabled}
            open={open}
            onOpenChange={setOpen}
            menu={{
                'aria-label': label,
                items: tokens.map((token) => ({
                    key: token.key,
                    label: (
                        <MenuRow
                            glyph={<LocalOffer />}
                            label={
                                <span className={styles.tokenMenuText}>
                                    {token.label}
                                    <small>{token.sample}</small>
                                </span>
                            }
                        />
                    ),
                })),
                onClick: ({ key }) => {
                    setOpen(false);
                    editor.chain().focus().insertContent(`{{${key}}}`).run();
                },
            }}
        >
            <button
                type="button"
                className={`${styles.toolBtn} ${styles.menuBtn}`}
                onMouseDown={(e) => e.preventDefault()}
                onKeyDown={(e) => {
                    if (e.key === 'Escape' && open) setOpen(false);
                }}
                title={label}
                aria-label={label}
                aria-haspopup="menu"
                aria-expanded={open}
                data-testid="m3-toolbar-placeholders"
            >
                <LocalOffer />
                <ArrowDropDown className={styles.caret} />
            </button>
        </Dropdown>
    );
};

type ToolbarProps = {
    editor: Editor;
    /** Read mode / version look-back: formatting stays visible but inert (Figma 1261-51137). */
    disabled?: boolean;
    /** Leading control before the first divider — the maximize/exit-fullscreen button. */
    leading?: React.ReactNode;
    /** Pinned action after the scrollable format controls. */
    trailing?: React.ReactNode;
    /** Whether the heading menu offers the Auto-Chapters toggles (only with anchors). */
    anchorsEnabled?: boolean;
    /** Per heading level: whether a new heading automatically gets an anchor. */
    autoChapters?: Record<number, boolean>;
    onToggleAutoChapters?: (level: number) => void;
    /** Template placeholders (key -> i18n label key) inserted as literal `${key}` text. */
    placeholders?: { [key: string]: string };
    /** `{{key}}` tokens with a sample value, offered by the "Platzhalter einfügen" menu. */
    textTokens?: TextToken[];
    /** Opens the image file picker (upload to the tenant media endpoint). */
    onInsertImage?: () => void;
    /** Upload in flight: the image button shows busy state. */
    imageUploading?: boolean;
};

const Toolbar = ({
    editor,
    disabled,
    leading,
    trailing,
    anchorsEnabled,
    autoChapters,
    onToggleAutoChapters,
    placeholders,
    textTokens,
    onInsertImage,
    imageUploading,
}: ToolbarProps) => {
    const { t } = useTranslation();
    const promptLink = () => {
        if (editor.isActive('link')) {
            editor.chain().focus().unsetLink().run();
            return;
        }
        // eslint-disable-next-line no-alert
        const url = window.prompt('URL');
        if (url) editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    };

    return (
        <div className={styles.toolbar} data-testid="m3-toolbar">
            {/* The maximize/exit button stays pinned (always reachable, esp. in
                mobile fullscreen) — only the rest of the bar scrolls sideways. */}
            {leading}
            {leading && <span className={styles.vDivider} />}
            {/* The disabled toolbar has no focusable descendants; its named scroll region must remain
                keyboard reachable. This is the documented scroll-region exception to the lint rule. */}
            {/* eslint-disable jsx-a11y/no-noninteractive-tabindex -- scrollable region with disabled controls */}
            <div
                className={styles.toolbarScroll}
                tabIndex={disabled ? 0 : undefined}
                role="region"
                aria-label={t('editor.toolbar.label', 'Formatting toolbar')}
            >
                {/* A disabled fieldset natively disables every formatting control inside
                (read mode / version look-back) without touching each button. */}
                <fieldset className={styles.toolFieldset} disabled={disabled}>
                    <div className={styles.toolGroup}>
                        <ToolButton
                            title={t('editor.toolbar.undo', 'Undo')}
                            onClick={() => editor.chain().focus().undo().run()}
                            disabled={!editor.can().undo()}
                        >
                            <Undo />
                        </ToolButton>
                        <ToolButton
                            title={t('editor.toolbar.redo', 'Redo')}
                            onClick={() => editor.chain().focus().redo().run()}
                            disabled={!editor.can().redo()}
                        >
                            <Redo />
                        </ToolButton>
                    </div>
                    {/* Early in the bar: the card is narrower than the toolbar, and the legal
                        editors' placeholders must not hide behind the horizontal scroll. */}
                    {textTokens && textTokens.length > 0 && (
                        <>
                            <span className={styles.vDivider} />
                            <div className={styles.toolGroup}>
                                <TextTokenMenu editor={editor} tokens={textTokens} disabled={disabled} />
                            </div>
                        </>
                    )}
                    <span className={styles.vDivider} />
                    <div className={styles.toolGroup}>
                        <HeadingMenu
                            editor={editor}
                            disabled={disabled}
                            anchorsEnabled={anchorsEnabled}
                            autoChapters={autoChapters ?? {}}
                            onToggleAutoChapters={(level) => onToggleAutoChapters?.(level)}
                        />
                        <Dropdown
                            trigger={['click']}
                            disabled={disabled}
                            menu={{
                                items: [
                                    {
                                        key: 'bullet',
                                        label: (
                                            <MenuRow
                                                glyph={<FormatListBulleted />}
                                                label={t('editor.listMenu.bullet', 'Bullet list')}
                                            />
                                        ),
                                    },
                                    {
                                        key: 'ordered',
                                        label: (
                                            <MenuRow
                                                glyph={<FormatListNumbered />}
                                                label={t('editor.listMenu.ordered', 'Numbered list')}
                                            />
                                        ),
                                    },
                                    {
                                        key: 'task',
                                        label: (
                                            <MenuRow
                                                glyph={<ChecklistIcon />}
                                                label={t('editor.listMenu.checklist', 'Checklist')}
                                            />
                                        ),
                                    },
                                ],
                                onClick: ({ key }) => {
                                    if (key === 'bullet') editor.chain().focus().toggleBulletList().run();
                                    else if (key === 'ordered') editor.chain().focus().toggleOrderedList().run();
                                    else editor.chain().focus().toggleTaskList().run();
                                },
                            }}
                        >
                            <button
                                type="button"
                                className={`${styles.toolBtn} ${styles.menuBtn} ${
                                    editor.isActive('bulletList') ||
                                    editor.isActive('orderedList') ||
                                    editor.isActive('taskList')
                                        ? styles.active
                                        : ''
                                }`}
                                onMouseDown={(e) => e.preventDefault()}
                                title={t('editor.toolbar.lists', 'Lists')}
                            >
                                <FormatListBulleted />
                                <ArrowDropDown className={styles.caret} />
                            </button>
                        </Dropdown>
                        <ToolButton
                            title={t('editor.toolbar.blockquote', 'Blockquote')}
                            active={editor.isActive('blockquote')}
                            onClick={() => editor.chain().focus().toggleBlockquote().run()}
                        >
                            <FormatQuote />
                        </ToolButton>
                        <ToolButton
                            title={t('editor.toolbar.codeBlock', 'Code block')}
                            active={editor.isActive('codeBlock')}
                            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                        >
                            <DataObject />
                        </ToolButton>
                    </div>
                    <span className={styles.vDivider} />
                    <div className={styles.toolGroup}>
                        <ToolButton
                            title={t('editor.toolbar.bold', 'Bold')}
                            active={editor.isActive('bold')}
                            onClick={() => editor.chain().focus().toggleBold().run()}
                        >
                            <FormatBold />
                        </ToolButton>
                        <ToolButton
                            title={t('editor.toolbar.italic', 'Italic')}
                            active={editor.isActive('italic')}
                            onClick={() => editor.chain().focus().toggleItalic().run()}
                        >
                            <FormatItalic />
                        </ToolButton>
                        <ToolButton
                            title={t('editor.toolbar.strikethrough', 'Strikethrough')}
                            active={editor.isActive('strike')}
                            onClick={() => editor.chain().focus().toggleStrike().run()}
                        >
                            <StrikethroughS />
                        </ToolButton>
                        <ToolButton
                            title={t('editor.toolbar.inlineCode', 'Inline code')}
                            active={editor.isActive('code')}
                            onClick={() => editor.chain().focus().toggleCode().run()}
                        >
                            <Code />
                        </ToolButton>
                        <ToolButton
                            title={t('editor.toolbar.underline', 'Underline')}
                            active={editor.isActive('underline')}
                            onClick={() => editor.chain().focus().toggleUnderline().run()}
                        >
                            <FormatUnderlined />
                        </ToolButton>
                        <Dropdown
                            trigger={['click']}
                            disabled={disabled}
                            menu={{
                                items: [
                                    ...HIGHLIGHT_COLORS.map(({ key, color, fallback }) => ({
                                        key,
                                        label: (
                                            <MenuRow
                                                glyph={
                                                    <span
                                                        className={styles.colorSwatch}
                                                        style={{ backgroundColor: color }}
                                                    />
                                                }
                                                label={t(`editor.highlight.${key}`, fallback)}
                                            />
                                        ),
                                    })),
                                    { type: 'divider' as const },
                                    {
                                        key: 'none',
                                        label: (
                                            <MenuRow
                                                glyph={<FormatColorReset />}
                                                label={t('editor.highlight.remove', 'Remove highlight')}
                                            />
                                        ),
                                    },
                                ],
                                onClick: ({ key }) => {
                                    if (key === 'none') {
                                        editor.chain().focus().unsetHighlight().run();
                                        return;
                                    }
                                    const chosen = HIGHLIGHT_COLORS.find((entry) => entry.key === key);
                                    if (chosen) editor.chain().focus().setHighlight({ color: chosen.color }).run();
                                },
                            }}
                        >
                            <button
                                type="button"
                                className={`${styles.toolBtn} ${styles.menuBtn} ${
                                    editor.isActive('highlight') ? styles.active : ''
                                }`}
                                onMouseDown={(e) => e.preventDefault()}
                                title={t('editor.toolbar.highlight', 'Highlighter')}
                            >
                                <BorderColor />
                                <ArrowDropDown className={styles.caret} />
                            </button>
                        </Dropdown>
                        <ToolButton
                            title={t('editor.toolbar.link', 'Link')}
                            active={editor.isActive('link')}
                            onClick={promptLink}
                        >
                            <LinkIcon />
                        </ToolButton>
                    </div>
                    <span className={styles.vDivider} />
                    <div className={styles.toolGroup}>
                        <ToolButton
                            title={t('editor.toolbar.superscript', 'Superscript')}
                            active={editor.isActive('superscript')}
                            onClick={() => editor.chain().focus().toggleSuperscript().run()}
                        >
                            <SuperscriptIcon />
                        </ToolButton>
                        <ToolButton
                            title={t('editor.toolbar.subscript', 'Subscript')}
                            active={editor.isActive('subscript')}
                            onClick={() => editor.chain().focus().toggleSubscript().run()}
                        >
                            <SubscriptIcon />
                        </ToolButton>
                    </div>
                    <span className={styles.vDivider} />
                    <div className={styles.toolGroup}>
                        <ToolButton
                            title={t('editor.toolbar.alignLeft', 'Align left')}
                            active={editor.isActive({ textAlign: 'left' })}
                            onClick={() => editor.chain().focus().setTextAlign('left').run()}
                        >
                            <FormatAlignLeft />
                        </ToolButton>
                        <ToolButton
                            title={t('editor.toolbar.alignCenter', 'Align center')}
                            active={editor.isActive({ textAlign: 'center' })}
                            onClick={() => editor.chain().focus().setTextAlign('center').run()}
                        >
                            <FormatAlignCenter />
                        </ToolButton>
                        <ToolButton
                            title={t('editor.toolbar.alignRight', 'Align right')}
                            active={editor.isActive({ textAlign: 'right' })}
                            onClick={() => editor.chain().focus().setTextAlign('right').run()}
                        >
                            <FormatAlignRight />
                        </ToolButton>
                        <ToolButton
                            title={t('editor.toolbar.justify', 'Justify')}
                            active={editor.isActive({ textAlign: 'justify' })}
                            onClick={() => editor.chain().focus().setTextAlign('justify').run()}
                        >
                            <FormatAlignJustify />
                        </ToolButton>
                    </div>
                    <span className={styles.vDivider} />
                    <div className={styles.toolGroup}>
                        <button
                            type="button"
                            className={`${styles.toolBtn} ${styles.withLabel}`}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={onInsertImage}
                            disabled={imageUploading}
                            aria-busy={imageUploading}
                            title={t('editor.toolbar.addImage', 'Add image')}
                        >
                            <ImageIcon />
                            <span>
                                {imageUploading
                                    ? t('editor.image.upload.uploading', 'Uploading…')
                                    : t('editor.toolbar.add', 'Add')}
                            </span>
                        </button>
                    </div>
                    {placeholders && Object.keys(placeholders).length > 0 && (
                        <>
                            <span className={styles.vDivider} />
                            <div className={styles.toolGroup}>
                                <Dropdown
                                    trigger={['click']}
                                    disabled={disabled}
                                    menu={{
                                        items: Object.entries(placeholders).map(([key, label]) => ({
                                            key,
                                            label: <MenuRow glyph={<TextFields />} label={t(label)} />,
                                        })),
                                        onClick: ({ key }) => editor.chain().focus().insertContent(`\${${key}}`).run(),
                                    }}
                                >
                                    <button
                                        type="button"
                                        className={`${styles.toolBtn} ${styles.menuBtn}`}
                                        onMouseDown={(e) => e.preventDefault()}
                                        title={t('editor.plugin.placeholder.select.placeholder', 'Placeholder')}
                                    >
                                        <TextFields />
                                        <ArrowDropDown className={styles.caret} />
                                    </button>
                                </Dropdown>
                            </div>
                        </>
                    )}
                </fieldset>
            </div>
            {/* eslint-enable jsx-a11y/no-noninteractive-tabindex */}
            {trailing}
        </div>
    );
};

/**
 * MUI Material 3 "Tip Tap Editor Module" (Figma Admin.ORISO 1:34903).
 * Controlled rich-text editor: `value` HTML in / `onChange` HTML out.
 * Publish / version history are UI-wired; their persistence needs a backend
 * (versioning API) that does not exist yet — flagged as a follow-up.
 */
export const M3RichTextEditor = ({
    title = 'Impressum',
    icon: IconComponent = Fingerprint,
    value = '',
    versions: flatVersions = [],
    versionSections,
    versionHistoryState = 'available',
    versionHistoryStatusLabel,
    currentVersionLabel,
    onRestoreVersion,
    onViewVersionChange,
    onChange,
    placeholder = 'Text eingeben …',
    placeholders,
    languages = [{ value: 'de', label: 'Deutsch' }],
    language = 'de',
    onLanguageChange,
    versionLabel = 'Latest Version',
    publishing,
    readOnly,
    fluid,
    contentLanguage,
    hideHeader,
    fullscreenLabel,
    fullscreenActionPlacement,
    plainText = false,
    languageSlot,
    consentSlot,
    topicSlot,
    onPublishTemplate,
    publishTemplateDisabledReason,
    helpSlot,
    headerAction,
    snackbarSlot,
    comparison,
    aboveEditorSlot,
    textTokens,
    editorSlot,
    belowSlot,
    actionsLeading,
    readOnlyFooter,
    enableAnchors = true,
    publishLabel,
    publishTemplateLabel,
    dirty,
    onPublish,
    onSaveDraft,
    saveDraftLabel,
}: M3RichTextEditorProps) => {
    // Every look-back path (select, restore, label) works on one list; sections only
    // change how the menu groups it.
    const versions = useMemo(
        () => (versionSections ? versionSections.flatMap((section) => section.versions) : flatVersions),
        [flatVersions, versionSections],
    );
    const publishTemplateReasonId = useId();
    const editorDomId = useId();
    const titleDomId = `${editorDomId}-title`;
    const { t, i18n } = useTranslation();
    const [maximized, setMaximized] = useState(false);
    const fullscreenActionRef = useRef<HTMLDivElement>(null);
    const restoreFullscreenFocus = useRef(false);
    useEffect(() => {
        if (!maximized && restoreFullscreenFocus.current) {
            restoreFullscreenFocus.current = false;
            fullscreenActionRef.current?.querySelector('button')?.focus();
        }
    }, [maximized]);
    const [templateMaximized, setTemplateMaximized] = useState(false);
    const [localComparisonOpen, setLocalComparisonOpen] = useState(false);
    const comparisonOpen = comparison?.open ?? localComparisonOpen;
    const comparisonOwnHtml = comparison?.htmlByLanguage?.[language];
    const comparisonShown = comparison && {
        html: comparisonOwnHtml ?? comparison.html,
        language: comparisonOwnHtml !== undefined ? language : comparison.language,
        note:
            comparison.htmlByLanguage && comparisonOwnHtml === undefined
                ? comparison.fallbackNote?.(comparison.language ?? '')
                : undefined,
    };
    const setComparisonOpen = (open: boolean) => {
        setLocalComparisonOpen(open);
        if (!open) setTemplateMaximized(false);
        comparison?.onOpenChange?.(open);
    };
    useEffect(() => {
        if (!comparisonOpen) setTemplateMaximized(false);
    }, [comparisonOpen]);
    const [editing, setEditing] = useState(dirty === true);
    const [localDirty, setLocalDirty] = useState(false);
    const [savingLocal, setSavingLocal] = useState(false);
    const savingDraft = useRef(false);
    const canSaveDraft = dirty ?? localDirty;
    // Whether the "link to section" chapter menu in the bubble is open (arrow flips up).
    const [crossRefOpen, setCrossRefOpen] = useState(false);
    // "19.07.26 | 12:34 Uhr" (Figma 1271-70892) — locale-aware, "Uhr" only in German.
    const locale = i18n?.language || 'de';
    const formatVersionDate = (date: Date) =>
        `${date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' })} | ` +
        `${date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}` +
        `${locale.startsWith('de') ? ' Uhr' : ''}`;
    // "Auto Chapters" (Figma 1280-73045): per heading level, whether new
    // headings automatically get a clickable anchor for this editor session.
    // Titles are translated and therefore not safe persistence identifiers.
    const [autoChapters, setAutoChapters] = useState<Record<number, boolean>>({ 1: true, 2: true, 3: true });
    const toggleAutoChapters = (level: number) =>
        setAutoChapters((current) => {
            const next = { ...current, [level]: !(current[level] !== false) };
            return next;
        });
    // Which saved version is being viewed (null = the editable current draft).
    const [viewingVersionId, setViewingVersionId] = useState<string | null>(null);
    // Single entry point for the switch, so every path that changes what the editor
    // shows also tells the card — a version selected here but not there would put an
    // archived body next to a live consent sentence.
    const viewVersion = (versionId: string | null) => {
        setViewingVersionId(versionId);
        onViewVersionChange?.(versionId);
    };
    const viewingVersion = versions.find((v) => v.id === viewingVersionId) ?? null;
    const versionSnackbar = viewingVersion ? (
        <EditorHintSnackbar
            layout="long"
            text={`${t('legal.m3Editor.viewingVersion')}: ${viewingVersion.label}`}
            onClose={() => viewVersion(null)}
            closeLabel={t('legal.m3Editor.closeVersionView')}
            onDismiss={() => viewVersion(null)}
            actionLabel={t('legal.m3Editor.backToDraft')}
            secondaryAction={
                !readOnly && onRestoreVersion && viewingVersion.restorable !== false
                    ? {
                          label: t('legal.m3Editor.restoreVersion'),
                          onClick: () => {
                              onRestoreVersion(viewingVersion.content);
                              viewVersion(null);
                          },
                      }
                    : undefined
            }
        />
    ) : null;
    const noticeItems = [
        versionSnackbar && { key: `viewing-version:${viewingVersionId}`, node: versionSnackbar },
        ...editorSnackbarItems(snackbarSlot, 'editor-hint'),
    ];
    // "Ansehen" of a notice raised inside the editor lands on the editor's own heading (or its card
    // when the header is hidden): a visible, non-empty target, not the wrapper the pop-up marker sits in.
    const editorNotices = noticeItems.some(Boolean) ? (
        <EditorJumpContext.Provider value={hideHeader ? editorDomId : titleDomId}>
            <EditorSnackbarQueue items={noticeItems} />
        </EditorJumpContext.Provider>
    ) : null;
    // What the editor surface shows: a looked-at version, else the live draft.
    const displayedContent = viewingVersion ? viewingVersion.content : value;
    // Editable only when not read-only AND not looking at an old version.
    const editorEditable = !readOnly && !viewingVersion && (!onSaveDraft || editing || canSaveDraft);
    // Anchors only make sense for the built-in editor; an editorSlot brings
    // its own TiptapEditor with its own anchor row.
    const anchorsEnabled = enableAnchors && !editorSlot && !plainText;
    // Published before chapter navigation existed, many legal documents have
    // headings without ids. Editing may persist ids on change; a reader must
    // stay non-mutating, so stamp them only into the display copy.
    const editorContent = useMemo(() => {
        const content = plainText ? normalizePlainTextBreaks(displayedContent ?? '') : displayedContent;
        return !editorEditable && anchorsEnabled ? ensureHeadingAnchorIds(content) : content;
    }, [anchorsEnabled, displayedContent, editorEditable, plainText]);

    // Image upload (WP-3b): editor + handler live behind refs so the drop/paste
    // handlers captured at editor creation always see the current instances.
    const editorRef = useRef<Editor | null>(null);
    const syncingContentRef = useRef(false);
    const syncedVersionIdRef = useRef(viewingVersionId);
    const imageUpload = useEditorImageUpload(() => editorRef.current);
    const uploadAndInsertRef = useRef(imageUpload.uploadAndInsert);
    uploadAndInsertRef.current = imageUpload.uploadAndInsert;

    const buildEditorProps = () => ({
        attributes: editorSurfaceAttributes(!editorEditable, title),
        ...(plainText
            ? plainTextEditorHandlers(() => editorRef.current)
            : createImageDropPasteHandlers((files) => {
                  if (editorRef.current?.isEditable) {
                      uploadAndInsertRef.current(files);
                  }
              })),
    });

    const editor = useEditor({
        shouldRerenderOnTransaction: true,
        enableInputRules: !plainText,
        enablePasteRules: !plainText,
        extensions: plainText
            ? [
                  StarterKit.configure({
                      bold: false,
                      italic: false,
                      strike: false,
                      code: false,
                      codeBlock: false,
                      heading: false,
                      bulletList: false,
                      orderedList: false,
                      listItem: false,
                      blockquote: false,
                      horizontalRule: false,
                      hardBreak: false,
                      link: false,
                      underline: false,
                      listKeymap: false,
                      trailingNode: false,
                  }),
                  Placeholder.configure({ placeholder }),
              ]
            : [
                  StarterKit.configure({ link: false, underline: false, listKeymap: false, trailingNode: false }),
                  Underline,
                  Link.configure({ openOnClick: false, autolink: false }),
                  ResolvingImage,
                  Highlight.configure({ multicolor: true }),
                  TaskList,
                  TaskItem.configure({ nested: true }),
                  Subscript,
                  Superscript,
                  TextAlign.configure({ types: ['heading', 'paragraph'] }),
                  Placeholder.configure({ placeholder }),
                  // Word contract: empty space below a final heading belongs to a
                  // body paragraph — created on demand, never in the read-only
                  // reader (see trailingParagraph.ts).
                  TrailingParagraph,
                  ...(anchorsEnabled ? [HeadingAnchors] : []),
              ],
        content: editorContent,
        editable: editorEditable,
        editorProps: buildEditorProps(),
        onUpdate: ({ editor: e }) => {
            if (e.isEditable && !syncingContentRef.current) {
                if (dirty === undefined && onSaveDraft) setLocalDirty(true);
                onChange?.(e.isEmpty ? '' : e.getHTML());
            }
        },
    });

    useEffect(() => {
        editorRef.current = editor;
    }, [editor]);

    // If the viewed version disappears from `versions` (the list changed), drop
    // back to the editable draft rather than leaving a stale id selected.
    useEffect(() => {
        if (viewingVersionId && !versions.some((v) => v.id === viewingVersionId)) {
            setViewingVersionId(null);
            onViewVersionChange?.(null);
        }
        // `onViewVersionChange` is intentionally not a dependency: an inline callback
        // would re-run this reset on every render of the parent.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [versions, viewingVersionId]);

    useEffect(() => {
        // Keep the drop/paste image handlers when re-pinning the label — setOptions
        // replaces editorProps wholesale.
        editor?.setOptions({
            editorProps: buildEditorProps(),
        });
    }, [editor, title, editorEditable]);

    // A draft restored outside the editor (for example, an adopted template)
    // must remain immediately editable and saveable.
    useEffect(() => {
        if (dirty) setEditing(true);
    }, [dirty]);

    useEffect(() => {
        if (dirty === false && savingDraft.current) {
            savingDraft.current = false;
            setEditing(false);
        }
    }, [dirty]);

    useEffect(() => {
        if (editor && anchorsEnabled) {
            [1, 2, 3].forEach((level) => editor.commands.setAutoHeadingAnchors(autoChapters[level] !== false, level));
        }
    }, [editor, anchorsEnabled, autoChapters]);

    // Shared anchor-navigation behavior — same hook as the form-bound TiptapEditor.
    const { anchors, shouldShowAnchorMenu, activeAnchorId, scrollToAnchor, removeAnchor, handleContentClickCapture } =
        useHeadingAnchorNav(editor, { enabled: anchorsEnabled, editable: editorEditable });

    useEffect(() => {
        if (!editor) return;
        const incoming = editorContent || '';
        const current = editor.isEmpty ? '' : editor.getHTML();
        if (incoming !== current && !(isEmptyHtml(incoming) && editor.isEmpty)) {
            // A published version is a read-only look-back. Sync it and the
            // retained draft while edits are disabled, so neither transition
            // can publish the viewed HTML through the controlled onChange.
            syncingContentRef.current = true;
            try {
                if (syncedVersionIdRef.current !== viewingVersionId || !editorEditable) editor.setEditable(false);
                editor.commands.setContent(incoming, { emitUpdate: false });
            } finally {
                syncingContentRef.current = false;
            }
        }
        editor.setEditable(editorEditable);
        syncedVersionIdRef.current = viewingVersionId;
    }, [editorContent, editor, editorEditable, viewingVersionId]);

    const functionBarRef = useRef<HTMLDivElement>(null);
    const [footerScroll, setFooterScroll] = useState({ left: false, right: false });
    useEffect(() => {
        const bar = functionBarRef.current;
        if (!bar) return undefined;
        const update = () => {
            const left = bar.scrollLeft > 2;
            const right = bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 2;
            setFooterScroll((current) =>
                current.left === left && current.right === right ? current : { left, right },
            );
        };
        update();
        bar.addEventListener('scroll', update, { passive: true });
        window.addEventListener('resize', update);
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
        observer?.observe(bar);
        Array.from(bar.children).forEach((child) => observer?.observe(child));
        return () => {
            bar.removeEventListener('scroll', update);
            window.removeEventListener('resize', update);
            observer?.disconnect();
        };
    }, [versions.length, versionSections, comparison]);
    const scrollFooter = (direction: -1 | 1) =>
        functionBarRef.current?.scrollBy({
            left: direction * functionBarRef.current.clientWidth * 0.7,
            behavior: 'smooth',
        });

    if (!editor) return null;

    const html = () => (editorSlot || editor.isEmpty ? '' : editor.getHTML());
    // Prefer the explicit publication timestamp; fall back to the id for the AVV,
    // where the id is that timestamp.
    const versionDate = (version: EditorVersion) => parseVersionDate(version.publishedAt ?? version.id);
    const onlineSinceDate = versions.length > 0 ? versionDate(versions[versions.length - 1]) : null;
    // Read mode (published view / version look-back): text without box, outline
    // or padding (Figma 1261-51137). Only the built-in editor is restyled — an
    // editorSlot owns its own surface.
    const readMode = !editorEditable && !editorSlot;
    // Whether the text viewport is a scroll container of its own. The fixed
    // deck card and the fullscreen dialog cap the text and scroll it inside —
    // and since the owner demo of 2026-08-19 (reversing #594.3 for reading)
    // the fluid READ card does too: the chapter bar must stand still while
    // the text moves in its own box, and a chip click must never re-scroll
    // the host page. Only the fluid WRITE surface (e.g. the Erstantwort
    // editor) still grows with its content and lets the host scroll.
    const scrollsInternally = !fluid || maximized || readMode;

    // Maximize lives as the first toolbar control (Figma 1261-48667); in
    // fullscreen it becomes the red round exit button (Figma 1276-72139).
    const maximizeButton = (
        <button
            type="button"
            className={`${styles.toolBtn} ${styles.maximizeToolBtn} ${maximized ? styles.exitFullscreenBtn : ''}`}
            onClick={() => setMaximized((m) => !m)}
            title={maximized ? t('legal.m3Editor.minimize') : t('legal.m3Editor.maximize')}
            aria-label={maximized ? t('legal.m3Editor.minimize') : t('legal.m3Editor.maximize')}
        >
            {maximized ? <MinimizeContentIcon /> : <MaximizeContentIcon />}
        </button>
    );

    // Reader: no formatting bar at all. The version control only earns its
    // place when there is something to look back at.
    const showToolbar = !editorSlot && !readOnly && (!fullscreenLabel || editorEditable);
    const showNamedFullscreenAction = !plainText && !maximized && !!fullscreenLabel;
    const fullscreenInToolbar = fullscreenActionPlacement === 'toolbar' && showToolbar;
    const namedFullscreenAction = showNamedFullscreenAction && (
        <div
            className={fullscreenInToolbar ? styles.fullscreenToolbarAction : styles.fullscreenAction}
            ref={fullscreenActionRef}
        >
            <M3Button
                variant="tonal"
                icon={<MaximizeContentIcon />}
                onClick={() => {
                    restoreFullscreenFocus.current = true;
                    setMaximized(true);
                }}
            >
                {fullscreenLabel}
            </M3Button>
        </div>
    );
    const showEditorHeader = !hideHeader || (maximized && !!fullscreenLabel);
    // Disable, never hide (admin design rule): a tenant with a single active
    // language keeps the control — inert — so the admin sees WHICH language the
    // text is written in and that further languages exist as a concept at all.
    // Hiding it made the field look role-dependent (owner report 2026-09-03).
    const languageControl = languageSlot ?? (
        <SplitDropdown
            icon={<Language />}
            label={language.toUpperCase()}
            title={t('legal.m3Editor.chooseLanguage', 'Sprache wählen')}
            disabled={languages.length <= 1}
            menu={{
                selectable: true,
                selectedKeys: [language],
                items: languages.map((l) => ({ key: l.value, label: l.label })),
                onClick: ({ key }) => onLanguageChange?.(key),
            }}
        />
    );
    // One menu row per version, numbered within its own list so "Variante 3" of the
    // templates is not counted against the published versions.
    const versionMenuItem = (v: EditorVersion, index: number, list: EditorVersion[]) => {
        const from = versionDate(v);
        const until = index > 0 ? versionDate(list[index - 1]) : null;
        let range = v.label;
        if (from && until) {
            range = t('legal.m3Editor.versionRangePublished', {
                from: formatVersionDate(from),
                until: formatVersionDate(until),
            });
        } else if (from) {
            range = t('legal.m3Editor.versionRangeOnline', { from: formatVersionDate(from) });
        }
        return {
            key: v.id,
            label: (
                <span className={styles.versionMenuItem}>
                    <Restore />
                    <span>
                        <span className={styles.versionMenuName}>
                            {v.name ?? t('legal.m3Editor.versionVariant', { n: list.length - index })}
                        </span>
                        <span className={styles.versionMenuRange}>{v.detail ?? range}</span>
                    </span>
                </span>
            ),
        };
    };
    // Sectioned menu: current draft, then per section a small heading, its versions
    // (or an honest empty line) and the section's own "create" row.
    const sectionRows = (section: EditorVersionSection) => {
        let rows: NonNullable<MenuProps['items']> = [];
        if (section.versions.length > 0) {
            rows = section.versions.map((v, index) => versionMenuItem(v, index, section.versions));
        } else if (section.emptyLabel) {
            rows = [
                {
                    key: `empty:${section.key}`,
                    disabled: true,
                    label: <span className={styles.versionMenuEmpty}>{section.emptyLabel}</span>,
                },
            ];
        }
        const create =
            section.onCreate && section.createLabel && !readOnly
                ? [
                      {
                          key: `create:${section.key}`,
                          label: (
                              <span className={styles.versionMenuCreate}>
                                  <Add />
                                  <span>{section.createLabel}</span>
                              </span>
                          ),
                      },
                  ]
                : [];
        return [
            { type: 'divider' as const },
            {
                key: `section:${section.key}`,
                disabled: true,
                label: <span className={styles.versionMenuHeader}>{section.title}</span>,
            },
            ...rows,
            ...create,
        ];
    };
    const sectionedMenuItems: MenuProps['items'] = versionSections && [
        { key: 'current', label: currentVersionLabel ?? t('legal.m3Editor.versionCurrentDraft') },
        ...versionSections.flatMap(sectionRows),
    ];
    const historyUnavailable = versionHistoryState !== 'available';
    // Grouped history also contains sent templates. Only the live section can
    // describe what is currently online; its newest entry is always first.
    const liveVersions = versionSections
        ? versionSections.find((section) => section.key === 'live')?.versions ?? []
        : versions;
    const versionName = (version: EditorVersion, list: EditorVersion[]) =>
        version.name ?? t('legal.m3Editor.versionVariant', { n: list.length - list.indexOf(version) });
    const latestOnline = liveVersions[0];
    const selectedVersionList = viewingVersion
        ? versionSections?.find((section) => section.versions.includes(viewingVersion))?.versions ?? versions
        : versions;
    const displayedVersion = viewingVersion ?? (currentVersionLabel ? undefined : latestOnline);
    const displayedVersionName = displayedVersion
        ? versionName(displayedVersion, viewingVersion ? selectedVersionList : liveVersions)
        : currentVersionLabel ?? versionLabel;
    const displayedVersionDate = displayedVersion && versionDate(displayedVersion);
    const versionTooltip = displayedVersionDate
        ? `${displayedVersionName} · ${formatVersionDate(displayedVersionDate)}`
        : undefined;
    // A sectioned menu carries more than the published history (e.g. sent templates and the
    // "create" rows), so it stays even when that history is loading or missing — the host
    // then states the history's status inside its section.
    const showVersionControl = versionSections
        ? !readOnly || versions.length > 0
        : !historyUnavailable && (!readOnly || versions.length > 0);
    const showEditSave = !!onSaveDraft;
    const showActions =
        !readOnly && !viewingVersion && (!fluid || onPublish || showEditSave || actionsLeading || onPublishTemplate);
    const publishText = publishLabel ?? t('legal.m3Editor.publish');
    const publishTemplateText = publishTemplateLabel ?? t('legal.m3Editor.publishTemplate');

    const card = (
        <div
            className={`${styles.module} ${comparisonOpen && comparison ? styles.moduleComparing : ''} ${
                maximized ? styles.inDialog : ''
            } ${readMode ? styles.readMode : ''} ${fluid ? styles.fluid : ''} ${
                fullscreenLabel ? styles.documentReader : ''
            }`}
            id={editorDomId}
            data-testid="m3-editor"
        >
            {showEditorHeader && (
                <div className={styles.header}>
                    <IconComponent className={styles.headerIcon} aria-hidden />
                    <h2 id={titleDomId} className={styles.title}>
                        {title}
                    </h2>
                    {headerAction}
                </div>
            )}

            {/* `helpSlot` is part of the SAME header block `hideHeader` promises
                to drop (Figma 1227-17235 places it directly under the icon +
                title row it is documented against) — a host that hides the
                header but still passes a help slot must not have it reappear
                on its own (owner report 2026-08-18, H3/I2: the info line is
                explicitly part of "alles innerhalb blauer area"). */}
            {!hideHeader && helpSlot}

            {showEditorHeader && <hr className={`${styles.divider} ${styles.headerDivider}`} />}

            {!fullscreenInToolbar && namedFullscreenAction}

            {fullscreenLabel && maximized && (
                <div className={styles.readerFullscreenToolbar}>
                    <M3Button variant="tonal" icon={<MinimizeContentIcon />} onClick={() => setMaximized(false)}>
                        {t('legal.m3Editor.closeDialog')}
                    </M3Button>
                </div>
            )}

            {!plainText && showToolbar && (
                <Toolbar
                    editor={editor}
                    disabled={!editorEditable}
                    leading={fullscreenLabel ? undefined : maximizeButton}
                    trailing={fullscreenInToolbar ? namedFullscreenAction : undefined}
                    anchorsEnabled={anchorsEnabled}
                    autoChapters={autoChapters}
                    onToggleAutoChapters={toggleAutoChapters}
                    placeholders={placeholders}
                    textTokens={textTokens}
                    onInsertImage={imageUpload.openImagePicker}
                    imageUploading={imageUpload.uploading}
                />
            )}
            {!plainText && !showToolbar && !fullscreenLabel && <div className={styles.toolbar}>{maximizeButton}</div>}

            {aboveEditorSlot && <div className={styles.contentInset}>{aboveEditorSlot}</div>}

            <div
                className={`${styles.editorRegion} ${anchorsEnabled && anchors.length > 0 ? styles.hasAnchors : ''} ${
                    comparisonOpen && comparison ? styles.comparisonOpen : ''
                }`}
            >
                {comparisonOpen && comparison && (
                    <aside className={styles.comparisonReference} aria-label={comparison.title}>
                        <div className={styles.comparisonHeading}>
                            <strong>{comparison.title}</strong>
                            <button
                                type="button"
                                onClick={() => setComparisonOpen(false)}
                                aria-label={t('legal.m3Editor.closeComparison')}
                            >
                                <Close fontSize="small" />
                            </button>
                        </div>
                        {comparison.detail && <div className={styles.comparisonDetail}>{comparison.detail}</div>}
                        {comparisonShown?.note && <div className={styles.comparisonDetail}>{comparisonShown.note}</div>}
                        <div
                            className={styles.comparisonDocument}
                            lang={comparisonShown?.language}
                            // eslint-disable-next-line react/no-danger -- sanitize received template HTML at this rendering boundary
                            dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(comparisonShown?.html ?? '') }}
                        />
                        <div className={styles.comparisonFooter}>
                            <button
                                type="button"
                                className={styles.templateMaximize}
                                onClick={() => setTemplateMaximized(true)}
                                title={t('legal.m3Editor.maximizeTemplate')}
                                aria-label={t('legal.m3Editor.maximizeTemplate')}
                                aria-haspopup="dialog"
                            >
                                <MaximizeContentIcon />
                            </button>
                            {comparison.actions && <div className={styles.comparisonActions}>{comparison.actions}</div>}
                        </div>
                    </aside>
                )}
                {editorSlot ? (
                    <div className={styles.contentInset}>{editorSlot}</div>
                ) : (
                    <div className={styles.editorWrap} onClickCapture={handleContentClickCapture}>
                        <div
                            className={`${styles.editor} ${editorNotices ? styles.hasSnackbar : ''}`}
                            data-testid="m3-editor-surface"
                        >
                            {/* Reading mode: the text viewport is the named
                                landmark. It only becomes a tab stop when it
                                actually scrolls — a keyboard user must be able
                                to scroll it without a pointer (axe:
                                scrollable-region-focusable). Since the owner
                                demo of 2026-08-19 every READ surface scrolls
                                internally; only the fluid WRITE surface still
                                delegates scrolling to its host. */}
                            {/* `lang` on the text itself: long German compounds
                                ("Auftragsverarbeitungsvertrag") otherwise break
                                mid-word on a phone, because `hyphens: auto` has
                                no dictionary without it. */}
                            <div
                                className={styles.editorContentScroll}
                                lang={contentLanguage ?? language}
                                {...(!editorEditable ? { role: 'region', 'aria-label': title } : {})}
                                {...(!editorEditable && scrollsInternally
                                    ? // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
                                      { tabIndex: 0 }
                                    : {})}
                            >
                                <EditorContent editor={editor} />
                            </div>
                            {/* Blocker snackbar floats OVER the text area (Figma 1229-17864),
                                anchored above the chapter chips. */}
                            {editorNotices}
                            {/* Anchor chips live at the bottom of the text surface, with
                                overflow nav arrows (Figma 1261-48667 / 1280-73048). */}
                            {anchorsEnabled && (
                                <AnchorChips
                                    className={styles.anchorNav}
                                    anchors={anchors}
                                    activeId={activeAnchorId}
                                    editable={editorEditable}
                                    onSelect={scrollToAnchor}
                                    onRemove={removeAnchor}
                                    ariaLabel={t('editor.plugin.anchor.nav.label', 'Section anchors')}
                                />
                            )}
                        </div>
                    </div>
                )}
            </div>

            {anchorsEnabled && editorEditable && (
                <div className={styles.anchorBubbleHost}>
                    <BubbleMenu
                        editor={editor}
                        pluginKey="anchorLinkBubble"
                        updateDelay={150}
                        options={anchorBubbleOptions}
                        shouldShow={shouldShowAnchorMenu}
                    >
                        <div className={styles.anchorBubble}>
                            <Dropdown
                                trigger={['click']}
                                placement="top"
                                onOpenChange={setCrossRefOpen}
                                getPopupContainer={(trigger) => trigger.parentElement || document.body}
                                menu={{
                                    items: anchors.map((anchor) => ({ key: anchor.id, label: anchor.text })),
                                    onClick: ({ key }) =>
                                        editor
                                            .chain()
                                            .focus()
                                            .extendMarkRange('link')
                                            .setLink({ href: `#${key}` })
                                            .run(),
                                }}
                            >
                                <button type="button" className={styles.crossRefBtn}>
                                    <CrossReferenceIcon />
                                    <span>{t('editor.plugin.anchor.link.placeholder', 'Link to section')}</span>
                                    <KeyboardArrowDownIcon
                                        className={`${styles.crossRefArrow} ${
                                            crossRefOpen ? styles.crossRefArrowOpen : ''
                                        }`}
                                    />
                                </button>
                            </Dropdown>
                        </div>
                    </BubbleMenu>
                </div>
            )}

            {/* Lower function bar (Figma 1261-48667): up to four split buttons —
                language, consent template (slot), topic/department (slot),
                version history. Every one of them can be the only occupant, so
                each has to hold the bar open on its own. */}
            {(languageControl ||
                consentSlot ||
                topicSlot ||
                showVersionControl ||
                historyUnavailable ||
                comparison) && (
                <div className={styles.functionBarShell}>
                    <div
                        ref={functionBarRef}
                        className={styles.functionBar}
                        data-testid="m3-editor-function-bar"
                        data-tour-target="legal-tools"
                    >
                        {/* Tour anchors around slot content the editor does not own. */}
                        <span className={styles.tourAnchor} data-tour-target="legal-language">
                            {languageControl}
                        </span>
                        {consentSlot && (
                            <span className={styles.tourAnchor} data-tour-target="legal-consent">
                                {consentSlot}
                            </span>
                        )}
                        {topicSlot}
                        {historyUnavailable && !versionSections && versionHistoryStatusLabel && (
                            <span
                                className={`${styles.versionMenuHeader} ${styles.versionHistoryStatus}`}
                                role="status"
                            >
                                {versionHistoryStatusLabel}
                            </span>
                        )}
                        {showVersionControl && (
                            <SplitDropdown
                                icon={<VersionHistoryIcon />}
                                title={
                                    fullscreenLabel
                                        ? `${t('legal.m3Editor.versionHistory')}: ${displayedVersionName}`
                                        : t('legal.m3Editor.versionHistory')
                                }
                                tooltip={versionTooltip}
                                className={styles.versionHistoryControl}
                                overlayClassName={styles.versionHistoryOverlay}
                                label={displayedVersionName}
                                menu={{
                                    selectable: true,
                                    selectedKeys: [viewingVersionId ?? 'current'],
                                    items:
                                        sectionedMenuItems ??
                                        (versions.length > 0
                                            ? [
                                                  {
                                                      key: 'current',
                                                      label: t('legal.m3Editor.versionCurrentDraft'),
                                                  },
                                                  { type: 'divider' as const },
                                                  ...(onlineSinceDate
                                                      ? [
                                                            {
                                                                key: 'onlineSince',
                                                                disabled: true,
                                                                label: (
                                                                    <span className={styles.versionMenuHeader}>
                                                                        {t('legal.m3Editor.versionOnlineSince', {
                                                                            date: formatVersionDate(onlineSinceDate),
                                                                        })}
                                                                    </span>
                                                                ),
                                                            },
                                                        ]
                                                      : []),
                                                  ...versions.map((v, index) => versionMenuItem(v, index, versions)),
                                              ]
                                            : // Never published: say so explicitly instead of
                                              // offering a menu that looks broken (#768).
                                              [
                                                  {
                                                      key: 'empty',
                                                      disabled: true,
                                                      label: (
                                                          <span className={styles.versionMenuHeader}>
                                                              {t('legal.m3Editor.versionEmpty')}
                                                          </span>
                                                      ),
                                                  },
                                                  { key: 'latest', label: t('legal.m3Editor.versionLatest') },
                                              ]),
                                    onClick: ({ key }) => {
                                        if (key.startsWith('create:')) {
                                            const section = versionSections?.find((s) => `create:${s.key}` === key);
                                            viewVersion(null);
                                            section?.onCreate?.();
                                            return;
                                        }
                                        viewVersion(key === 'current' ? null : key);
                                    },
                                }}
                            />
                        )}
                        {comparison && (
                            <button
                                type="button"
                                className={styles.comparisonToggle}
                                aria-pressed={comparisonOpen}
                                data-tour-target="legal-compare"
                                onClick={() => setComparisonOpen(!comparisonOpen)}
                            >
                                <CompareArrows fontSize="small" />
                                {t(
                                    comparisonOpen
                                        ? 'legal.m3Editor.closeComparison'
                                        : 'legal.m3Editor.compareTemplate',
                                )}
                            </button>
                        )}
                    </div>
                    {footerScroll.left && (
                        <button
                            type="button"
                            className={`${styles.functionBarScrollCue} ${styles.functionBarScrollCueLeft}`}
                            aria-label={t('legal.m3Editor.scrollControlsBack', 'Weitere Steuerelemente links')}
                            onClick={() => scrollFooter(-1)}
                        >
                            ‹
                        </button>
                    )}
                    {footerScroll.right && (
                        <button
                            type="button"
                            className={`${styles.functionBarScrollCue} ${styles.functionBarScrollCueRight}`}
                            aria-label={t('legal.m3Editor.scrollControlsForward', 'Weitere Steuerelemente rechts')}
                            onClick={() => scrollFooter(1)}
                        >
                            ›
                        </button>
                    )}
                </div>
            )}

            {/* The deck card keeps its footer row even while no action is due — a
                card that shrinks whenever there is nothing to publish or save looks
                broken (owner feedback 2026-09-21); the read-only footer does the same.
                Fluid hosts grow with their content and keep the row only with actions. */}
            {showActions && (
                <>
                    <hr className={styles.divider} />

                    <div className={styles.actions} data-tour-target="legal-actions">
                        {actionsLeading && <div className={styles.actionsLeading}>{actionsLeading}</div>}
                        {onPublishTemplate && (
                            <span className={styles.actionWithReason} title={publishTemplateDisabledReason}>
                                <button
                                    type="button"
                                    className={`${styles.textBtn} ${styles.publishTemplate}`}
                                    data-tour-target="legal-forward"
                                    disabled={publishing || imageUpload.uploading || !!publishTemplateDisabledReason}
                                    aria-describedby={
                                        publishTemplateDisabledReason ? publishTemplateReasonId : undefined
                                    }
                                    onClick={onPublishTemplate}
                                    title={publishTemplateDisabledReason ? undefined : publishTemplateText}
                                >
                                    <PublishTemplateIcon />
                                    <span className={styles.actionLabel}>{publishTemplateText}</span>
                                </button>
                                {publishTemplateDisabledReason && (
                                    <span id={publishTemplateReasonId} className={styles.visuallyHidden}>
                                        {publishTemplateDisabledReason}
                                    </span>
                                )}
                            </span>
                        )}
                        {onPublish && (
                            <button
                                type="button"
                                className={`${styles.textBtn} ${styles.publish}`}
                                data-tour-target="legal-publish"
                                disabled={publishing || imageUpload.uploading}
                                aria-busy={publishing || imageUpload.uploading}
                                onClick={() => onPublish(html())}
                                title={publishText}
                            >
                                <PublishedIcon />
                                <span className={styles.actionLabel}>{publishText}</span>
                            </button>
                        )}
                        {showEditSave && onSaveDraft && (
                            <button
                                type="button"
                                className={`${styles.textBtn} ${styles.draft} ${editing ? styles.editActive : ''}`}
                                // Two anchors, one button: a tour may click "Bearbeiten" (opens
                                // the editor, saves nothing) but never "Speichern".
                                data-tour-target={canSaveDraft ? 'legal-save' : 'legal-edit'}
                                // `publishing` means "a submit is in flight" for every consumer
                                // of this shell (see LegalText/DataProcessingAgreement*/Dpia*),
                                // not specifically "the publish button was clicked" — so it must
                                // also block a second, overlapping draft save while one is
                                // already pending, the same way it already blocks Publish.
                                disabled={publishing || savingLocal || imageUpload.uploading}
                                aria-busy={publishing || savingLocal || imageUpload.uploading}
                                aria-pressed={editing}
                                onClick={async () => {
                                    if (!canSaveDraft) {
                                        setEditing(true);
                                        editor?.commands.focus();
                                        return;
                                    }
                                    savingDraft.current = true;
                                    setSavingLocal(true);
                                    try {
                                        const result = await onSaveDraft(html());
                                        if (result === false) {
                                            savingDraft.current = false;
                                            return;
                                        }
                                    } catch {
                                        savingDraft.current = false;
                                        return;
                                    } finally {
                                        setSavingLocal(false);
                                    }
                                    if (dirty === undefined) {
                                        savingDraft.current = false;
                                        setLocalDirty(false);
                                        setEditing(false);
                                    }
                                }}
                            >
                                {canSaveDraft ? <SaveDraftIcon /> : <EditIcon />}
                                <span className={styles.actionLabel}>
                                    {canSaveDraft ? saveDraftLabel ?? t('save') : t('edit')}
                                </span>
                            </button>
                        )}
                    </div>
                </>
            )}

            {readOnly && (
                <>
                    <hr className={styles.divider} />
                    <div className={styles.readOnlyFooter} data-testid="m3-readonly-footer">
                        {actionsLeading && <div className={styles.actionsLeading}>{actionsLeading}</div>}
                        {readOnlyFooter}
                    </div>
                </>
            )}

            {belowSlot}
        </div>
    );

    // Reuse the editor's modal layer, without mounting another editable editor
    // or expanding the compact reference inside the comparison.
    const templateDialog = comparisonOpen && comparison && (
        <Modal
            open={templateMaximized}
            closable={false}
            footer={null}
            centered
            width="min(1512px, calc(100vw - 96px))"
            className={styles.dialogModal}
            title={<span className={styles.templateDialogLabel}>{comparison.title}</span>}
            zIndex={EDITOR_FULLSCREEN_Z_INDEX + 1}
            onCancel={() => setTemplateMaximized(false)}
            styles={{
                mask: {
                    background: 'var(--admin-dialog-scrim, rgba(255, 255, 255, 0.8))',
                    backdropFilter: 'blur(4px)',
                },
                content: { padding: 0, background: 'transparent', boxShadow: 'none' },
                header: { margin: 0, background: 'transparent' },
            }}
        >
            <div className={styles.templateDialog}>
                <div className={styles.templateDialogHeader}>
                    <div>
                        <h2>{comparison.title}</h2>
                        {comparison.detail && <div className={styles.comparisonDetail}>{comparison.detail}</div>}
                        {comparisonShown?.note && <div className={styles.comparisonDetail}>{comparisonShown.note}</div>}
                    </div>
                    <button
                        type="button"
                        className={styles.templateDialogClose}
                        aria-label={t('legal.m3Editor.closeDialog')}
                        onClick={() => setTemplateMaximized(false)}
                    >
                        <Close />
                    </button>
                </div>
                <div
                    className={`${styles.comparisonDocument} ${styles.templateDialogDocument}`}
                    role="region"
                    aria-label={comparison.title}
                    lang={comparisonShown?.language}
                    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- keyboard access to the full scrollable template
                    tabIndex={0}
                    // eslint-disable-next-line react/no-danger -- sanitize received template HTML at this rendering boundary
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(comparisonShown?.html ?? '') }}
                />
            </div>
        </Modal>
    );

    // Fullscreen mode is a modal dialog (Figma 1007-27636) with a scrim,
    // centered card and round close button beside the top right corner. antd Modal provides focus trap + Escape handling.
    if (maximized) {
        return (
            <>
                <Modal
                    open
                    closable={false}
                    footer={null}
                    title={fullscreenLabel ? <span className={styles.fullscreenDialogName}>{title}</span> : undefined}
                    centered
                    width="min(1512px, calc(100vw - 96px))"
                    className={styles.dialogModal}
                    // Above every application overlay — see EDITOR_FULLSCREEN_Z_INDEX.
                    zIndex={EDITOR_FULLSCREEN_Z_INDEX}
                    onCancel={() => setMaximized(false)}
                    styles={{
                        mask: {
                            background: 'var(--admin-dialog-scrim, rgba(255, 255, 255, 0.8))',
                            backdropFilter: 'blur(4px)',
                        },
                        content: { padding: 0, background: 'transparent', boxShadow: 'none' },
                        header: fullscreenLabel ? { position: 'absolute', margin: 0 } : undefined,
                    }}
                    aria-label={title}
                >
                    <div className={styles.dialogLayout}>
                        {card}
                        <button
                            type="button"
                            className={styles.dialogClose}
                            aria-label={t('legal.m3Editor.closeDialog')}
                            onClick={() => setMaximized(false)}
                        >
                            <Close />
                        </button>
                    </div>
                </Modal>
                {templateDialog}
            </>
        );
    }

    return (
        <>
            {card}
            {templateDialog}
        </>
    );
};

export default M3RichTextEditor;
