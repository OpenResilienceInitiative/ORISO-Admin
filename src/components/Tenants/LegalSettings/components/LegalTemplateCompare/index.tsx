import { cloneElement, ReactElement, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { useTranslation } from 'react-i18next';
import { EditorHintSnackbar } from '../../../../FormPluginEditor/EditorHintSnackbar';
import {
    EditorSnackbarQueue,
    EditorSnackbarQueueItem,
    editorSnackbarItems,
} from '../../../../FormPluginEditor/EditorSnackbarQueue';
import { EDITOR_FULLSCREEN_Z_INDEX, type M3RichTextEditorProps } from '../../../../FormPluginEditor/M3RichTextEditor';
import { DpaLegalReader } from '../../../../DpaLegalForm/DpaLegalReader';
import { M3Button } from '../../../../M3Button';
import { Modal } from '../../../../Modal';
import { Notify } from '../../../../Notify';
import { RadioButton } from '../../../../radioButton/RadioButton';
import { jumpTo } from '../../../../Snackbar';
import type { LegalProposalAdoptionMode } from '../../../../../api/tenant/legalProposals';
import type { LegalTemplateArchive, LegalTemplateProposal } from '../../hooks/useLegalProposalInbox';
import { formatLegalDateTime } from '../../utils/legalDateTime';
import styles from './styles.module.scss';

type ComparisonHostProps = Pick<M3RichTextEditorProps, 'comparison' | 'snackbarSlot'>;

export interface LegalTemplateCompareProps {
    /** The newest adoptable template; absent = nothing to compare. */
    proposal?: LegalTemplateProposal;
    /** Who sent it: the platform (to a Träger) or the Träger (to a Beratungsstelle). */
    source: 'platform' | 'traeger';
    /** An agency tile may start closed; pending templates must remain discoverable. */
    tileOpen?: boolean;
    tileTarget?: string;
    onOpenTile?: () => void;
    documentType: 'privacy' | 'imprint';
    /** The editor's active language; the template is shown in the same one where it exists. */
    language: string;
    /** A draft exists (or unsaved work): adopting then archives it, after a confirmation. */
    hasDraft: boolean;
    readOnly?: boolean;
    readOnlyReason?: string;
    /** Adopting is blocked for another reason than permissions (e.g. an open draft conflict). */
    adoptBlockedReason?: string;
    archives?: LegalTemplateArchive[];
    /** Every received template for this document, newest first, whatever its state (#1024). */
    history?: LegalTemplateProposal[];
    /**
     * Agency level (#1724): Fachbereiche that publish a text of their own and would not follow the
     * adopted template. `ask` lets the admin decide whether the template replaces them; without
     * `ask` (a single Fachbereich, where keeping its text would make adopting pointless) it does.
     * The decision is passed to `onAdopt` as `replaceOwnTexts`.
     */
    ownTexts?: { count: number; ask: boolean };
    onAdopt: (mode: LegalProposalAdoptionMode, replaceOwnTexts?: boolean) => Promise<void> | void;
    onDismiss: () => Promise<void> | void;
    /** The own draft — the normal editor, unchanged. */
    children: ReactElement<ComparisonHostProps>;
}

/** The template per language without the `__meta` translation records, sanitised for display. */
const sanitizeByLanguage = (content: Record<string, string>) =>
    Object.fromEntries(
        Object.entries(content)
            .filter(([key]) => !key.includes('__'))
            .map(([key, html]) => [key, DOMPurify.sanitize(html ?? '')]),
    );

const pickLanguage = (content: Record<string, string>, language: string) => {
    if (content[language] !== undefined) return { language, html: content[language] };
    const fallback = content.de !== undefined ? 'de' : Object.keys(content)[0];
    return { language: fallback, html: fallback ? content[fallback] : '' };
};

/**
 * One received legal template beside the own draft (ORISO-Admin#1070). Both rungs use it:
 * platform → Träger and Träger → Beratungsstelle; only the permissions differ. The template
 * is read-only and selectable, adopting copies it into the draft and publishes nothing, and
 * dismissing never touches local work.
 */
export const LegalTemplateCompare = ({
    proposal,
    source,
    tileOpen,
    tileTarget,
    onOpenTile,
    documentType,
    language,
    hasDraft,
    readOnly = false,
    readOnlyReason,
    adoptBlockedReason,
    archives = [],
    history = [],
    ownTexts,
    onAdopt,
    onDismiss,
    children,
}: LegalTemplateCompareProps) => {
    const { t, i18n } = useTranslation();
    const locale = i18n?.language?.split('-')[0] || 'de';
    const [openedId, setOpenedId] = useState<number>();
    const [closedId, setClosedId] = useState<number>();
    const [confirming, setConfirming] = useState(false);
    const [choosing, setChoosing] = useState(false);
    const [scope, setScope] = useState<'all' | 'withoutOwnText'>();
    const [pending, setPending] = useState<'adopt' | 'dismiss'>();
    const [archivesOpen, setArchivesOpen] = useState(false);
    const [archiveId, setArchiveId] = useState<number>();
    const [historyOpen, setHistoryOpen] = useState(false);
    const [historyId, setHistoryId] = useState<number>();

    const isNew = proposal?.status === 'PENDING';
    const shown = useMemo(() => pickLanguage(proposal?.content ?? {}, language), [proposal?.content, language]);
    const safeHtml = useMemo(() => DOMPurify.sanitize(shown.html ?? ''), [shown.html]);
    const safeByLanguage = useMemo(() => sanitizeByLanguage(proposal?.content ?? {}), [proposal?.content]);
    const askScope = !!ownTexts?.ask && ownTexts.count > 0;
    const replacesWithoutAsking = !!ownTexts && !ownTexts.ask && ownTexts.count > 0;
    const sourceLabel = t(`legal.proposal.source.${source}`);
    const adoptDisabled = readOnly || !!adoptBlockedReason || !!pending;
    // Owner decision 2026-09-20 on #1024: adoption is a copy, not a reference.
    const ownership = <p>{t(`legal.proposal.ownership.${source}`)}</p>;

    const run = async (action: 'adopt' | 'dismiss', call: () => Promise<void> | void) => {
        setPending(action);
        try {
            await call();
        } finally {
            setPending(undefined);
        }
    };
    const adoptAs = (mode: LegalProposalAdoptionMode, replaceOwnTexts = replacesWithoutAsking) =>
        run('adopt', () => (ownTexts ? onAdopt(mode, replaceOwnTexts) : onAdopt(mode)));
    const adopt = () => {
        if (adoptDisabled) return;
        if (askScope) {
            setScope(undefined);
            setChoosing(true);
            return;
        }
        if (hasDraft) {
            setConfirming(true);
            return;
        }
        adoptAs('CREATE_IF_EMPTY');
    };

    const archivesButton = archives.length > 0 && (
        <M3Button variant="text" onClick={() => setArchivesOpen(true)}>
            {t('legal.proposal.archives.open', { count: archives.length })}
        </M3Button>
    );
    const historyButton = history.length > 0 && (
        <M3Button variant="text" onClick={() => setHistoryOpen(true)}>
            {t('legal.proposal.history.open', { count: history.length })}
        </M3Button>
    );
    const selectedHistory = history.find((entry) => entry.id === historyId) ?? history[0];
    const historyDialog = historyOpen && selectedHistory && (
        <Modal
            titleKey="legal.proposal.history.title"
            descriptionKey="legal.proposal.history.beside"
            cancelLabelKey="legal.proposal.close"
            onClose={() => setHistoryOpen(false)}
            width={720}
        >
            <ul className={styles.historyList} aria-label={t('legal.proposal.history.title')}>
                {history.map((entry) => (
                    <li key={entry.id}>
                        <M3Button
                            variant={entry.id === selectedHistory.id ? 'tonal' : 'text'}
                            aria-pressed={entry.id === selectedHistory.id}
                            onClick={() => setHistoryId(entry.id)}
                        >
                            {formatLegalDateTime(entry.createdAt, locale)}
                        </M3Button>
                        <span className={styles.historyMeta}>
                            {sourceLabel} · <strong>{t(`legal.proposal.history.status.${entry.status}`)}</strong>
                            {entry.decidedAt && (entry.status === 'ADOPTED' || entry.status === 'DISMISSED')
                                ? ` ${t('legal.proposal.history.decidedAt', {
                                      date: formatLegalDateTime(entry.decidedAt, locale),
                                  })}`
                                : ''}
                        </span>
                    </li>
                ))}
            </ul>
            <DpaLegalReader
                html={DOMPurify.sanitize(pickLanguage(selectedHistory.content, language).html ?? '')}
                label={t('legal.proposal.history.title')}
                testId="legal-proposal-history-reader"
            />
        </Modal>
    );
    const selectedArchive = archives.find((archive) => archive.id === archiveId) ?? archives[0];
    const archiveDialog = archivesOpen && selectedArchive && (
        <Modal
            titleKey="legal.proposal.archives.title"
            descriptionKey="legal.proposal.archives.description"
            cancelLabelKey="legal.proposal.close"
            onClose={() => setArchivesOpen(false)}
            width={720}
        >
            {archives.length > 1 && (
                <div className={styles.archiveList} role="group" aria-label={t('legal.proposal.archives.title')}>
                    {archives.map((archive) => (
                        <M3Button
                            key={archive.id}
                            variant={archive.id === selectedArchive.id ? 'tonal' : 'text'}
                            aria-pressed={archive.id === selectedArchive.id}
                            onClick={() => setArchiveId(archive.id)}
                        >
                            {formatLegalDateTime(archive.archivedAt, locale)}
                        </M3Button>
                    ))}
                </div>
            )}
            <p className={styles.archiveMeta}>
                {t('legal.proposal.archives.entry', {
                    saved: formatLegalDateTime(selectedArchive.draftSavedAt, locale),
                    archived: formatLegalDateTime(selectedArchive.archivedAt, locale),
                })}
            </p>
            <DpaLegalReader
                html={DOMPurify.sanitize(pickLanguage(selectedArchive.content, language).html ?? '')}
                label={t('legal.proposal.archives.title')}
                testId="legal-archive-reader"
            />
        </Modal>
    );

    const impact = proposal?.departmentImpact;
    // The editor owns the comparison layout. Add one read-only reference and one
    // editor-local notice to either the tenant editor or the agency card that
    // forwards these two props; neither route creates another editor instance.
    if (proposal) {
        const host = children;
        const originalSlot = host.props.snackbarSlot;
        const originalItems = editorSnackbarItems(originalSlot, 'existing-editor-notice');
        const showNotice = isNew && closedId !== proposal.id && openedId !== proposal.id;
        const notice: EditorSnackbarQueueItem | false = showNotice &&
            tileOpen !== false && {
                key: `template:${source}:${proposal.id}`,
                node: (
                    <EditorHintSnackbar
                        layout="long"
                        text={
                            <>
                                <strong>{t('legal.proposal.new')}</strong> · {sourceLabel}. {t('legal.proposal.sentAt')}{' '}
                                {formatLegalDateTime(proposal.createdAt, locale)}. {t('legal.proposal.noticeDraftSafe')}
                            </>
                        }
                        onClose={() => setClosedId(proposal.id)}
                        onDismiss={readOnly ? undefined : () => run('dismiss', onDismiss)}
                        actionDisabled={!!pending}
                        actionLabel={readOnly ? undefined : t('legal.help.snackbar.dismiss')}
                        secondaryAction={{
                            label: t('legal.proposal.preview'),
                            onClick: () => setOpenedId(proposal.id),
                        }}
                    />
                ),
            };
        const injected = cloneElement(host, {
            comparison: {
                title: `${sourceLabel} · ${t(`legal.proposal.document.${documentType}`)}`,
                html: safeHtml,
                language: shown.language,
                htmlByLanguage: safeByLanguage,
                fallbackNote: (fallback: string) => t('legal.proposal.otherLanguage', { language: fallback }),
                open: openedId === proposal.id,
                onOpenChange: (next) => setOpenedId(next ? proposal.id : undefined),
                detail: (
                    <>
                        {t('legal.proposal.sentAt')} {formatLegalDateTime(proposal.createdAt, locale)}
                        {impact && (
                            <p>
                                {t('legal.proposal.departmentImpact', {
                                    count: impact.affected,
                                    notAffected: impact.notAffected,
                                })}
                            </p>
                        )}
                        {!readOnly && ownership}
                        {replacesWithoutAsking && <p>{t('legal.proposal.scope.single')}</p>}
                        {readOnly && readOnlyReason && <p role="note">{readOnlyReason}</p>}
                        {adoptBlockedReason && <p role="note">{adoptBlockedReason}</p>}
                    </>
                ),
                actions: (
                    <>
                        {archivesButton}
                        {isNew && (
                            <M3Button
                                variant="outlined"
                                disabled={readOnly || !!pending}
                                loading={pending === 'dismiss'}
                                onClick={() => run('dismiss', onDismiss)}
                            >
                                {t('legal.proposal.dismiss')}
                            </M3Button>
                        )}
                        <span data-tour-target="legal-proposal-adopt">
                            <M3Button
                                variant="filled"
                                disabled={adoptDisabled}
                                loading={pending === 'adopt'}
                                onClick={adopt}
                            >
                                {t('legal.proposal.adopt')}
                            </M3Button>
                        </span>
                    </>
                ),
            },
            snackbarSlot:
                notice || originalItems.length ? <EditorSnackbarQueue items={[notice, ...originalItems]} /> : undefined,
        });
        const previewAction = {
            label: t('legal.proposal.preview'),
            onClick: () => {
                const openPreview = () => {
                    onOpenTile?.();
                    setOpenedId(proposal.id);
                };
                if (tileTarget) jumpTo({ target: tileTarget, onJump: openPreview });
                else openPreview();
            },
        };
        const dismissAction = {
            label: t('legal.help.snackbar.dismiss'),
            onClick: () => run('dismiss', onDismiss),
            disabled: !!pending,
        };
        return (
            <>
                {showNotice && tileOpen === false && (
                    <Notify
                        severity="info"
                        title={t('legal.proposal.new')}
                        causeKey={`legal-template:${source}:${proposal.id}`}
                        jump={false}
                        onClose={() => setClosedId(proposal.id)}
                        actions={readOnly ? [previewAction] : [previewAction, dismissAction]}
                    >
                        {sourceLabel}. {t('legal.proposal.sentAt')} {formatLegalDateTime(proposal.createdAt, locale)}.{' '}
                        {t('legal.proposal.noticeDraftSafe')}
                    </Notify>
                )}
                {historyButton && <div className={styles.bar}>{historyButton}</div>}
                {injected}
                {confirming && (
                    <Modal
                        titleKey="legal.proposal.replace.title"
                        okLabelKey="legal.proposal.replace.confirm"
                        cancelLabelKey="cancel"
                        onConfirm={() => {
                            setConfirming(false);
                            adoptAs('ARCHIVE_AND_REPLACE');
                        }}
                        onClose={() => setConfirming(false)}
                    >
                        <p>{t('legal.proposal.replace.content')}</p>
                        {ownership}
                    </Modal>
                )}
                {choosing && ownTexts && (
                    <Modal
                        // Above a maximised editor, where the adopt button can sit (#1724).
                        zIndex={EDITOR_FULLSCREEN_Z_INDEX + 1}
                        titleKey="legal.proposal.scope.title"
                        okLabelKey="legal.proposal.scope.confirm"
                        cancelLabelKey="cancel"
                        confirmDisabled={!scope}
                        onConfirm={() => {
                            if (!scope) return;
                            setChoosing(false);
                            adoptAs(hasDraft ? 'ARCHIVE_AND_REPLACE' : 'CREATE_IF_EMPTY', scope === 'all');
                        }}
                        onClose={() => setChoosing(false)}
                    >
                        <p>{t('legal.proposal.scope.description', { count: ownTexts.count })}</p>
                        <fieldset className={styles.scope}>
                            <legend className={styles.scopeLegend}>{t('legal.proposal.scope.title')}</legend>
                            <RadioButton
                                name={`legal-template-scope-${proposal.id}`}
                                value="all"
                                inputId={`legal-template-scope-all-${proposal.id}`}
                                label={t('legal.proposal.scope.all', { count: ownTexts.count })}
                                checked={scope === 'all'}
                                type="default"
                                handleRadioButton={() => setScope('all')}
                            />
                            <RadioButton
                                name={`legal-template-scope-${proposal.id}`}
                                value="withoutOwnText"
                                inputId={`legal-template-scope-without-${proposal.id}`}
                                label={t('legal.proposal.scope.withoutOwnText')}
                                checked={scope === 'withoutOwnText'}
                                type="default"
                                handleRadioButton={() => setScope('withoutOwnText')}
                            />
                        </fieldset>
                        {hasDraft && <p>{t('legal.proposal.scope.replacesDraft')}</p>}
                        {ownership}
                    </Modal>
                )}
                {archiveDialog}
                {historyDialog}
            </>
        );
    }

    return (
        <>
            {(historyButton || archivesButton) && (
                <div className={styles.bar}>
                    {historyButton}
                    {archivesButton}
                </div>
            )}
            {children}
            {archiveDialog}
            {historyDialog}
        </>
    );
};

export default LegalTemplateCompare;
