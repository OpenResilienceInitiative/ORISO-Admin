import { useCallback, useState } from 'react';

import { useTranslation } from 'react-i18next';
import { useAdminFeedback } from '../../../../hooks/useAdminFeedback';
import {
    clearLegalDraft,
    clearLegalDraftIfUnchanged,
    LegalDraft,
    LegalDraftDocument,
    PublishedDraftClaim,
    legalDraftKey,
    readLegalDraft,
    writeLegalDraft,
} from '../utils/legalDraftStorage';

interface LegalDraftState {
    /** The scope key this snapshot was read for — guards against cross-user leakage. */
    key: string | undefined;
    draft?: LegalDraft;
    savedDraft?: LegalDraft;
}

const readState = (key: string | undefined): LegalDraftState => {
    const stored = readLegalDraft(key);
    return { key, draft: stored, savedDraft: stored };
};

export interface UseLegalDraftResult {
    /**
     * The draft as it was found in storage — deliberately NOT refreshed on save.
     * Callers use it to seed the editor and as part of the card's remount key, so
     * saving a draft never yanks the editor out from under the admin's cursor.
     */
    draft?: LegalDraft;
    /** Timestamp of the most recent save (loaded or just written). */
    savedAt?: string;
    /** A newer version was published after the draft was last saved. */
    isStale: boolean;
    /**
     * Saves the whole editable state of the document. The consent map is part of
     * it, not an extra: a draft that stored only the body while reporting success
     * would lose the consent wording on the next reload.
     */
    saveDraft: (contentByLanguage: Record<string, string>, consentByLanguage?: Record<string, string>) => boolean;
    /** Returns whether the draft is really gone — callers must not drop further state otherwise. */
    discardDraft: () => boolean;
    /** Discard after publish only if the stored revision is still the one rendered at confirmation. */
    discardPublishedDraft: () => void;
    /** Handed to the publish mutation so removing the published draft survives unmounting. */
    publishedDraftClaim?: PublishedDraftClaim;
}

/**
 * Device-local draft for one legal document, scoped by `<tenantId>:<opaque user id>`.
 *
 * Tenant-level legal content has no draft state in the backend (see
 * `legalDraftStorage`), so this is the stop-gap that stops admins from having to
 * choose between publishing an unfinished document and losing their work. It is
 * explicitly local: the UI that renders `savedAt` must say so.
 */
export const useLegalDraft = (
    document: LegalDraftDocument,
    scope: string | undefined,
    baseVersionId?: string,
    onError?: (message: string) => void,
): UseLegalDraftResult => {
    const { notification } = useAdminFeedback();
    const { t } = useTranslation();
    const key = legalDraftKey(document, scope);
    // Key, draft and save markers live in ONE state object so they can never
    // disagree: an effect would let the render right after a scope change still
    // return the previous scope's draft — i.e. one frame of another user's text.
    // `savedDraft` is tracked apart from the (deliberately frozen) draft
    // record: re-saving a stale draft against the current version has to clear the
    // stale warning, which reading it off the frozen record would not do.
    const [state, setState] = useState<LegalDraftState>(() => readState(key));
    // Render-phase adjustment for a changed scope — React's documented pattern for
    // derived state, and the only way to keep this synchronous.
    const current = state.key === key ? state : readState(key);
    if (current !== state) {
        setState(current);
    }
    const { draft, savedDraft } = current;

    const saveDraft = useCallback(
        (contentByLanguage: Record<string, string>, consentByLanguage?: Record<string, string>) => {
            if (!key) {
                return false;
            }
            const written = writeLegalDraft(key, contentByLanguage, baseVersionId, consentByLanguage);
            if (!written) {
                // Quota exceeded or storage disabled: nothing was stored, so say so
                // instead of confirming a save the admin would rely on.
                const message = t('legal.draft.saveError');
                if (onError) onError(message);
                else notification.error({ message });
                return false;
            }
            setState((previous) => ({ ...previous, savedDraft: written }));
            notification.success({ message: t('legal.draft.saved'), duration: 4 });
            return true;
        },
        [baseVersionId, key, onError, t],
    );

    const discardDraft = useCallback(() => {
        if (!key) {
            // No scope yet: there is nothing stored to discard, and nothing to warn about.
            return true;
        }
        if (!clearLegalDraft(key)) {
            // The draft is still on disk — keep showing it rather than pretending it
            // is gone and resurrecting it on the next load.
            const message = t('legal.draft.discardError');
            if (onError) onError(message);
            else notification.error({ message });
            return false;
        }
        setState({ key });
        return true;
    }, [key, onError, t]);

    const discardPublishedDraft = useCallback(() => {
        if (!key || !savedDraft) return;
        // Other tabs can change localStorage without a render in this tab, and the
        // publish mutation may already have removed the record ('absent').
        const removal = clearLegalDraftIfUnchanged(key, savedDraft);
        if (removal === 'cleared' || removal === 'absent') {
            setState((previous) => (previous.key === key ? { key } : previous));
            return;
        }
        if (removal === 'failed') {
            // The publication is no longer "current" here, so onError may be muted.
            notification.error({ message: t('legal.draft.discardError') });
            return;
        }
        // If this editor did not save its own newer draft, show the newer
        // persisted draft instead of reopening the reminder for the old one.
        const stored = readLegalDraft(key);
        setState((previous) =>
            previous.key === key && previous.savedDraft === savedDraft
                ? { key, draft: stored, savedDraft: stored }
                : previous,
        );
    }, [key, savedDraft, t, notification]);

    const savedBaseVersionId = savedDraft?.baseVersionId;
    const isStale = !!savedBaseVersionId && !!baseVersionId && savedBaseVersionId !== baseVersionId;

    // What a publish needs to remove this draft later, even if this component unmounts first.
    const publishedDraftClaim = key && savedDraft ? { key, draft: savedDraft } : undefined;

    return {
        draft,
        savedAt: savedDraft?.savedAt,
        isStale,
        saveDraft,
        discardDraft,
        discardPublishedDraft,
        publishedDraftClaim,
    };
};
