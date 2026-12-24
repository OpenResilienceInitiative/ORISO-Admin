import { useEffect, useId, useMemo, useState } from 'react';
import { Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import { GdprIcon, ImprintIcon } from '../../../../CustomIcons/LegalIcons';
import { legalTextTokensFor } from '../../../../PlaceholderTemplate/placeholderTokens';
import { M3RichTextEditor, M3RichTextEditorProps } from '../../../../FormPluginEditor/M3RichTextEditor';
import { TileHelpButton } from '../../../../TileHelp';
import { LegalDocumentTile } from '../LegalDocumentTile';
import { legalTextHelp, privacyHelp } from '../LegalText/help';
import { isSameDraftContent } from '../../utils/draftComparison';
import { TemplateSplitButton } from '../../../../PlaceholderTemplate';
import { LegalContentLanguageSelect } from '../LegalContentLanguageSelect';
import { LegalConsentField } from '../LegalConsentField';
import { ConsentUnavailableNotice } from '../ConsentUnavailableNotice';
import { DraftStatusSnackbar } from '../DraftStatusSnackbar';
import { PublishSourceWarningModal } from '../PublishSourceWarningModal';
import { TranslateOnPublishModal } from '../TranslateOnPublishModal';
import { EditorHintSnackbar } from '../../../../FormPluginEditor/EditorHintSnackbar';
import { Notify } from '../../../../Notify';
import { EditorSnackbarQueue, editorSnackbarItems } from '../../../../FormPluginEditor/EditorSnackbarQueue';
import { useLegalContentTranslation } from '../../hooks/useLegalContentTranslation';
import { consentPublicationBlockers } from '../../utils/consentTextValidation';
import type { ConsentUnavailableReason } from '../../utils/consentUnavailable';
import { toEditorVersions } from '../../utils/legalVersionOptions';
import { useConsentTemplates } from '../../hooks/useConsentTemplates';
import { useViewedLegalVersion } from '../../hooks/useViewedLegalVersion';
import { LegalTextVersion } from '../../../../../types/legalVersion';
import { TranslateRequest, TranslateResponse } from '../../../../../types/translation';
import styles from './styles.module.scss';

/** `INHERITED_*`: no own text at this level; the card shows the level above's (#1066). */
export type DepartmentPublicationStatus = 'DRAFT' | 'PUBLISHED' | 'INHERITED_FROM_TRAEGER' | 'INHERITED_FROM_AGENCY';

const STATUS_LABEL_KEYS: Record<DepartmentPublicationStatus, string> = {
    DRAFT: 'tenants.legal.departmentDataProtection.status.draft',
    PUBLISHED: 'tenants.legal.departmentDataProtection.status.published',
    INHERITED_FROM_TRAEGER: 'tenants.legal.departmentDataProtection.status.inheritedFromTraeger',
    INHERITED_FROM_AGENCY: 'tenants.legal.departmentDataProtection.status.inheritedFromAgency',
};

interface DepartmentDataProtectionCardProps {
    /** Element id of the card root, so a pop-up can jump to it. */
    anchorId?: string;
    /** Name of the Fachbereich (topic) this data privacy policy belongs to — shown in the header. */
    departmentName?: string;
    /** The complete stored content map (language -> HTML), including keys we do not render. */
    initialContentByLanguage?: Record<string, string>;
    /** The languages offered for editing (tenant's active languages + stored ones). */
    languages?: string[];
    /**
     * Explicit override of the language shown first; defaults to the legal source
     * language, or to the first offered language when the source is not offered.
     */
    defaultLanguage?: string;
    /** Current publication status of the department's data privacy policy. */
    publicationStatus?: DepartmentPublicationStatus;
    /**
     * #1724: the editor opens on a draft saved beside the published text, saved at this time
     * (`yyyy-MM-ddTHH:mm:ss`). The status tag keeps saying what the public sees; the card adds a
     * draft tag (when that differs) and the draft notice with its Discard action.
     */
    draftSavedAt?: string;
    /** Discards the pending draft; without it the notice offers no Discard action. */
    onDiscardDraft?: () => void;
    /** A discard is in flight. */
    discardingDraft?: boolean;
    /**
     * Persist the edited content: publish=true finalises it, publish=false stores a draft.
     * Always receives the COMPLETE merged content map — loaded content plus the edited
     * languages — so languages the admin did not touch are never dropped. The third
     * argument carries the consent sentences when the card edits them (see
     * `consentByLanguage`); it is `undefined` whenever the consent field is not shown.
     */
    onSave: (
        contentByLanguage: Record<string, string>,
        publish: boolean,
        consentByLanguage?: Record<string, string>,
    ) => void;
    saving?: boolean;
    /**
     * Previously published versions of THIS text, newest first (ADR-021 decision 3) —
     * browsable read-only through the editor's version select. Empty while the
     * AgencyService history endpoints of #250 are not deployed yet.
     */
    versions?: LegalTextVersion[];
    /**
     * The history request FAILED (403, 500, network) — as opposed to an empty
     * history. The card says so instead of showing a menu that claims nothing was
     * ever published, which is the one answer the look-back must never invent.
     */
    versionsUnavailable?: boolean;
    /**
     * The consent sentences (language → sentence) stored with this data-protection
     * policy. `undefined` means the backend does not carry the field yet, and the
     * consent editor is not offered at all — the DPP card behaves exactly as before.
     * ADR-021 decision 4: the consent text is a FIELD of the policy, so it lives in
     * this card and is published with it.
     */
    consentByLanguage?: Record<string, string>;
    /**
     * Why the consent sentence cannot be edited for the CURRENT selection (#914).
     * Set it and the consent trigger's place holds a muted stand-in that explains
     * itself when pressed, instead of standing empty; leave it out and the slot
     * behaves exactly as before — which is what a backend that does not carry
     * `consentText` yet must keep getting.
     *
     * Ignored while the consent editor is offered, and on the imprint, which never
     * has a consent gate (ADR-021 decision 7).
     */
    consentUnavailableReason?: ConsentUnavailableReason;
    /**
     * Name of the level the consent sentence is inherited FROM (e.g. the Träger), shown as a notice
     * on the languages this level has not overridden. Together with `ownConsentByLanguage` — the
     * overrides that exist at THIS level — the card can answer the question per language, which the
     * container cannot: the active language lives in here.
     *
     * Omitted when there is nothing above this level to inherit from.
     */
    consentInheritedFrom?: string;
    /** The consent sentences authored at THIS level; a language absent here is inherited. */
    ownConsentByLanguage?: Record<string, string>;
    /**
     * Machine-translation call (wired by the container). When present, publishing offers
     * the translate-on-publish modal and non-source languages get a per-field
     * "translate from the original" button. Draft saves never translate.
     */
    onTranslate?: (request: TranslateRequest) => Promise<TranslateResponse>;
    /** Selects the legal document presentation while retaining the shared publication workflow. */
    documentType?: 'privacy' | 'imprint';
    /** Selects whether the document belongs to the whole agency or one concrete department. */
    documentScope?: 'agency' | 'department';
    /**
     * Fachbereich switcher for the editor's lower function bar, between language and version
     * (Figma 1261:52149). Absent when the card edits a single fixed department.
     */
    departmentSlot?: React.ReactNode;
    /** The editor snackbar place (e.g. the draft status), passed through to the editor. */
    snackbarSlot?: React.ReactNode;
    /** Quiet state line(s) for the tile, shown under the description (for example an open draft decision). */
    statusSlot?: React.ReactNode;
    comparison?: M3RichTextEditorProps['comparison'];
    errorMessage?: string;
    onCloseError?: () => void;
    /**
     * The signed-in admin may not change legal content (#609). The card then reads —
     * editor, publish, draft-save and the consent sentence all inert — instead of
     * offering actions the server would refuse. Disabled rather than hidden, so it
     * stays visible which document the Fachbereich has.
     */
    readOnly?: boolean;
    /** Replaces the description when the card is read-only, saying who maintains the text instead. */
    readOnlyReason?: string;
    /** Use the shared legal-document shell on pages with collapsible tiles. */
    collapsible?: boolean;
    defaultOpen?: boolean;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
}

/**
 * Editor card for a department's (Fachbereich = agency × topic) own data privacy policy
 * (Datenschutzerklärung) in the M3 editor shell. Mirrors the tenant DPA card but is
 * per-Fachbereich: it offers both a draft-save and a publish action, with the current
 * status shown as a tag, and looks back at the publication history OF THAT Fachbereich —
 * the container scopes `versions` to whatever the switcher selected (#812). Publishing
 * offers to machine-translate the source text into the other active languages.
 */
export const DepartmentDataProtectionCard = ({
    departmentName,
    initialContentByLanguage = {},
    languages = ['de'],
    defaultLanguage,
    publicationStatus,
    draftSavedAt,
    onDiscardDraft,
    discardingDraft = false,
    onSave,
    saving,
    onTranslate,
    documentType = 'privacy',
    documentScope = 'department',
    departmentSlot,
    snackbarSlot,
    statusSlot,
    comparison,
    errorMessage,
    onCloseError,
    versions = [],
    versionsUnavailable = false,
    consentByLanguage,
    consentUnavailableReason,
    readOnly = false,
    readOnlyReason,
    collapsible = false,
    defaultOpen,
    open,
    onOpenChange,
    anchorId,
}: DepartmentDataProtectionCardProps) => {
    const { t, i18n } = useTranslation();
    const locale = i18n?.language?.split('-')[0] || 'de';
    const published = publicationStatus === 'PUBLISHED';
    const documentKeyPrefix = documentScope === 'agency' ? 'tenants.legal.agency' : 'tenants.legal.department';
    const documentKeySuffix = documentType === 'imprint' ? 'Imprint' : 'DataProtection';
    // The consent sentence belongs to the policy, never to the imprint (ADR-021
    // decision 7 — the imprint is an information duty and never a consent gate).
    const consentEnabled = documentType === 'privacy' && consentByLanguage !== undefined;
    // The stand-in only ever replaces a consent control that would otherwise be
    // there: never on the imprint, and never next to the live editor.
    const consentUnavailable = documentType === 'privacy' && !consentEnabled ? consentUnavailableReason : undefined;
    const [consentEdits, setConsentEdits] = useState<Record<string, string>>({});
    const [consentTemplateId, setConsentTemplateId] = useState<number | string | undefined>(undefined);
    const [consentDialogOpen, setConsentDialogOpen] = useState(false);
    const consentMap = useMemo(
        () => ({ ...(consentByLanguage ?? {}), ...consentEdits }),
        [consentByLanguage, consentEdits],
    );
    const blockedLanguages = useMemo(
        () => (consentEnabled ? consentPublicationBlockers(consentMap) : []),
        [consentEnabled, consentMap],
    );
    // Links the blocked-publication notice to the consent action it marks invalid.
    const consentBlockedId = useId();
    const cardDomId = useId();
    const rootId = anchorId ?? cardDomId;
    const translateFieldId = useId();
    // Named the way the admin reads them ("Deutsch, Englisch"), not as wire codes:
    // the whole point of the notice is to send them to the right language tab.
    const blockedLanguageNames = useMemo(
        () => blockedLanguages.map((language) => t(`language.${language}`, language.toUpperCase())).join(', '),
        [blockedLanguages, t],
    );
    const {
        activeLanguage,
        setActiveLanguage,
        currentContent,
        sourceLanguage,
        targetLanguages,
        contentMapWithEdits,
        handleEditorChange,
        buildPublishMap,
        requestPublish,
        sourceWarningOpen,
        editedNonSourceLanguages,
        confirmSourceWarning,
        cancelSourceWarning,
        modalOpen,
        closeModal,
        translating,
        modalErrorKey,
        modalFailedLanguages,
        translateAndPublish,
        publishWithoutTranslation,
        showFieldTranslate,
        fieldTranslateDisabled,
        fieldTranslating,
        fieldErrorKey,
        translateActiveField,
    } = useLegalContentTranslation({
        initialContentByLanguage,
        languages,
        defaultLanguage,
        onTranslate,
        // The third argument is passed ONLY when this card owns the consent field —
        // a consumer without it must not be handed an `undefined` consent map it
        // would then have to distinguish from "cleared".
        onPublish: (contentByLanguage) =>
            consentEnabled ? onSave(contentByLanguage, true, consentMap) : onSave(contentByLanguage, true),
    });
    const consentTemplates = useConsentTemplates(activeLanguage);
    useEffect(() => {
        setConsentTemplateId(undefined);
    }, [activeLanguage, departmentName]);

    const legalTextTokens = useMemo(
        () =>
            legalTextTokensFor(documentType, 'agency').map((token) => ({
                key: token.key,
                label: t(token.labelKey, token.labelFallback),
                sample: token.sample,
            })),
        [t, documentType],
    );

    const editorVersions = useMemo(
        () => toEditorVersions(versions, activeLanguage, locale, t('tenants.legal.version.current')),
        [versions, activeLanguage, locale, t],
    );
    // Keeps the consent sentence on the same version as the body shown above it.
    const { onViewVersionChange, viewedConsent, isViewingVersion } = useViewedLegalVersion(versions);
    // Nothing about the consent sentence may be changed by a viewer without the
    // legal-text permission, or while an archived version is on screen.
    const consentLocked = readOnly || isViewingVersion;

    /**
     * Publishing is refused while an authored consent sentence lacks
     * `{{legal_links}}` (ADR-021 decision 2). The server rejects it too — running
     * the same check here means the admin is told which languages are affected
     * instead of losing the round trip to a generic 400.
     */
    // Owner call 2026-09-23: blocking errors read better as an error-coloured snackbar in the
    // editor than as an alert box below the card.
    const [consentBlockedClosed, setConsentBlockedClosed] = useState(false);
    const [versionsNoticeClosed, setVersionsNoticeClosed] = useState(false);
    // Closing hides this draft's notice only; a later save brings a new one.
    const [closedDraftNotice, setClosedDraftNotice] = useState<string | undefined>(undefined);
    // A published text with a pending draft: the public still sees the published one (#1724).
    const draftBesidePublished = !!draftSavedAt && publicationStatus !== 'DRAFT';
    const consentBlockedSnackbar =
        blockedLanguages.length > 0 ? (
            <span data-testid={consentBlockedClosed ? undefined : 'consent-publish-blocked'}>
                {/* The pop-up is not in the tree: keep the reason as the consent trigger's description. It stays
                    after the pop-up is closed, because the publication is still blocked. */}
                <span id={consentBlockedId} hidden>
                    {t('legal.consent.publishBlocked.description', { languages: blockedLanguageNames })}
                </span>
                {!consentBlockedClosed && (
                    <EditorHintSnackbar
                        tone="error"
                        text={t('legal.consent.publishBlocked.description', { languages: blockedLanguageNames })}
                        // "Ansehen" lands on the consent action that must be fixed, not on an empty wrapper.
                        jump={`[id="${rootId}"] [data-testid="consent-edit-trigger"]`}
                        onClose={() => setConsentBlockedClosed(true)}
                    />
                )}
            </span>
        ) : undefined;
    const editorNotices = [
        !!errorMessage && {
            key: `save-error:${errorMessage}`,
            node: <EditorHintSnackbar tone="error" text={errorMessage} onClose={() => onCloseError?.()} />,
        },
        versionsUnavailable &&
            !versionsNoticeClosed && {
                key: 'versions-unavailable',
                node: (
                    <span data-testid="legal-versions-unavailable">
                        <EditorHintSnackbar
                            tone="error"
                            text={
                                <>
                                    <strong>{t('legal.versions.unavailable.title')}</strong>{' '}
                                    {t('legal.versions.unavailable.description')}
                                </>
                            }
                            onClose={() => setVersionsNoticeClosed(true)}
                        />
                    </span>
                ),
            },
        consentBlockedSnackbar && { key: 'consent-blocked', node: consentBlockedSnackbar },
        !!draftSavedAt &&
            closedDraftNotice !== draftSavedAt && {
                key: `department-draft:${draftSavedAt}`,
                node: (
                    <DraftStatusSnackbar
                        savedAt={draftSavedAt}
                        documentName={t(`legal.proposal.document.${documentType}`)}
                        onDiscard={readOnly ? undefined : onDiscardDraft}
                        onClose={() => setClosedDraftNotice(draftSavedAt)}
                        pending={discardingDraft}
                    />
                ),
            },
        ...editorSnackbarItems(snackbarSlot, 'host-notice'),
    ];

    const handlePublish = () => {
        if (blockedLanguages.length > 0) {
            // Say why again, even after the notice was closed, and go to a language that is at fault.
            setConsentBlockedClosed(false);
            if (!blockedLanguages.includes(activeLanguage)) setActiveLanguage(blockedLanguages[0]);
            return;
        }
        requestPublish();
    };

    /**
     * Loading a template REPLACES the sentence of the language currently being
     * edited — the consent map is per language, so a template picked while
     * reading German must not overwrite the French wording as well.
     */
    const applyConsentTemplate = (id: number | string) => {
        const template = consentTemplates.find((entry) => entry.id === id);
        if (!template || consentLocked) return;
        setConsentTemplateId(id);
        setConsentEdits((current) => ({ ...current, [activeLanguage]: template.values.text }));
    };

    /*
     * The function bar's consent segment: the live chooser, or — where the consent
     * sentence cannot be edited for the current selection — the stand-in that says
     * why (#914). Nothing to edit is still something to say, so the segment no
     * longer collapses to nothing.
     */
    let consentControl: React.ReactNode;
    if (consentUnavailable) {
        consentControl = <ConsentUnavailableNotice reason={consentUnavailable} language={activeLanguage} />;
    } else if (consentEnabled) {
        consentControl = (
            <TemplateSplitButton
                activeTemplateId={consentTemplateId}
                disabled={consentLocked}
                label={t('legal.consent.editButton')}
                mainTestId="consent-edit-trigger"
                mainDataMissingToken={blockedLanguages.length > 0}
                mainInvalid={blockedLanguages.length > 0}
                mainDescribedBy={blockedLanguages.length > 0 ? consentBlockedId : undefined}
                templates={consentTemplates}
                onMainClick={() => setConsentDialogOpen(true)}
                onSelectTemplate={applyConsentTemplate}
            />
        );
    }

    const intro = (
        <>
            <div className={styles.header}>
                {departmentName && <span className={styles.department}>{departmentName}</span>}
                {/* Owner call 2026-09-23: the agency-wide text is live as soon as it is
                                saved, so it carries "Veröffentlicht" too. Without a tag there, a
                                published text read as a bug next to a tagged Fachbereich. */}
                {publicationStatus && (
                    <Tag color={published ? 'green' : 'default'} data-testid="legal-publication-status">
                        {t(STATUS_LABEL_KEYS[publicationStatus])}
                    </Tag>
                )}
                {/* #1724: the text above stays live; what the editor holds is an unpublished draft. */}
                {draftBesidePublished && <Tag data-testid="legal-draft-status">{t(STATUS_LABEL_KEYS.DRAFT)}</Tag>}
            </div>
            <p className={styles.description}>
                {readOnly && readOnlyReason
                    ? readOnlyReason
                    : t(`${documentKeyPrefix}${documentKeySuffix}.description`)}
            </p>
            {statusSlot}
        </>
    );
    const editor = (
        <div id={rootId} className={styles.card}>
            <M3RichTextEditor
                snackbarSlot={editorNotices.some(Boolean) ? <EditorSnackbarQueue items={editorNotices} /> : undefined}
                comparison={comparison}
                fullscreenLabel={t(readOnly ? 'legal.m3Editor.readFullscreen' : 'legal.m3Editor.openFullscreen')}
                title={t(`${documentKeyPrefix}${documentKeySuffix}.title`)}
                hideHeader={collapsible}
                icon={documentType === 'imprint' ? ImprintIcon : GdprIcon}
                headerAction={
                    <TileHelpButton
                        topic={documentType === 'imprint' ? legalTextHelp : privacyHelp}
                        tileTitle={t(`${documentKeyPrefix}${documentKeySuffix}.title`)}
                        tileIcon={documentType === 'imprint' ? <ImprintIcon /> : <GdprIcon />}
                    />
                }
                value={currentContent}
                dirty={
                    !isSameDraftContent(
                        { content: contentMapWithEdits, consent: consentMap },
                        { content: initialContentByLanguage, consent: consentByLanguage },
                        { compareConsent: consentEnabled },
                    )
                }
                readOnly={readOnly}
                onChange={readOnly ? undefined : handleEditorChange}
                publishing={saving}
                versionLabel={t('legal.m3Editor.versionLabel')}
                versions={editorVersions}
                // Restore = copy: the version's text becomes the active language's
                // draft; the published chain stays append-only and untouched.
                onRestoreVersion={handleEditorChange}
                onViewVersionChange={onViewVersionChange}
                /* Same disable-never-hide rule as the consent template button below:
                   a Träger with one active language must still see the switcher
                   (it went missing in #811, owner report 2026-09-03). */
                languageSlot={
                    <LegalContentLanguageSelect
                        languages={languages}
                        value={activeLanguage}
                        onChange={setActiveLanguage}
                        sourceLanguage={sourceLanguage}
                        contentMap={contentMapWithEdits}
                        translate={
                            showFieldTranslate
                                ? {
                                      onClick: translateActiveField,
                                      loading: fieldTranslating,
                                      // Translating writes into the editor, so it is an edit
                                      // like any other and follows the same gate (#609).
                                      disabled: fieldTranslateDisabled || readOnly,
                                      id: translateFieldId,
                                      tourTarget: 'legal-translate',
                                      // A failed translation is an event: a pop-up, never text in the layout.
                                      error: fieldErrorKey && (
                                          <Notify
                                              severity="error"
                                              title={t('legal.translation.field.error.title')}
                                              jump={translateFieldId}
                                          >
                                              {t(fieldErrorKey)}
                                          </Notify>
                                      ),
                                  }
                                : undefined
                        }
                    />
                }
                /* The consent sentence is a FIELD of this policy (ADR-021 decision 4),
                   so its template chooser belongs in this editor's function bar —
                   agency level only, by the owner's decision of 2026-08-19. It stays
                   visible but inert on read-only and archived surfaces: hiding it
                   would also hide that this level offers templates at all. The
                   control itself is built above, as `consentControl`. */
                consentSlot={consentControl}
                topicSlot={
                    consentEnabled || departmentSlot ? (
                        <>
                            {consentEnabled && (
                                <LegalConsentField
                                    hideTemplateChooser
                                    hideTrigger
                                    language={activeLanguage}
                                    open={consentDialogOpen}
                                    onOpenChange={setConsentDialogOpen}
                                    readOnly={consentLocked}
                                    value={(viewedConsent ?? consentMap)[activeLanguage] ?? ''}
                                    onChange={(next) =>
                                        setConsentEdits((current) => ({ ...current, [activeLanguage]: next }))
                                    }
                                />
                            )}
                            {departmentSlot}
                        </>
                    ) : undefined
                }
                helpSlot={collapsible ? undefined : intro}
                textTokens={legalTextTokens}
                onPublish={readOnly ? undefined : handlePublish}
                onSaveDraft={
                    readOnly
                        ? undefined
                        : () =>
                              consentEnabled
                                  ? onSave(buildPublishMap(), false, consentMap)
                                  : onSave(buildPublishMap(), false)
                }
                belowSlot={
                    <>
                        <PublishSourceWarningModal
                            open={sourceWarningOpen}
                            sourceLanguage={sourceLanguage}
                            editedLanguages={editedNonSourceLanguages}
                            onConfirm={confirmSourceWarning}
                            onCancel={cancelSourceWarning}
                        />
                        <TranslateOnPublishModal
                            open={modalOpen}
                            sourceLanguage={sourceLanguage}
                            targetLanguages={targetLanguages}
                            translating={translating}
                            errorKey={modalErrorKey}
                            failedLanguages={modalFailedLanguages}
                            onConfirm={translateAndPublish}
                            onSkip={publishWithoutTranslation}
                            onCancel={closeModal}
                        />
                    </>
                }
            />
            {/* A history that failed to load is not an empty history — see LegalText. */}
            {/* Shown as soon as ANY authored language is affected, not only after a
                failed publish attempt: the rule arrived after texts were live, so a
                stored sentence can be blocking on open, in a language that is not the
                one on screen. Waiting for the Publish click would hide that. */}
        </div>
    );
    if (!collapsible) return editor;
    const Icon = documentType === 'imprint' ? ImprintIcon : GdprIcon;
    return (
        <LegalDocumentTile
            icon={Icon}
            tourTarget={`agency-legal-${documentType}`}
            title={t(`${documentKeyPrefix}${documentKeySuffix}.title`)}
            status={
                publicationStatus
                    ? {
                          label: draftBesidePublished
                              ? `${t(STATUS_LABEL_KEYS[publicationStatus])} · ${t(STATUS_LABEL_KEYS.DRAFT)}`
                              : t(STATUS_LABEL_KEYS[publicationStatus]),
                          tone: publicationStatus === 'DRAFT' || draftBesidePublished ? 'attention' : 'neutral',
                      }
                    : undefined
            }
            help={documentType === 'imprint' ? legalTextHelp : privacyHelp}
            intro={intro}
            defaultOpen={defaultOpen}
            open={open}
            onOpenChange={onOpenChange}
        >
            {editor}
        </LegalDocumentTile>
    );
};

export default DepartmentDataProtectionCard;
