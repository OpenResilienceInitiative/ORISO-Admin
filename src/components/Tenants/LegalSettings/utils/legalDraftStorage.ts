/**
 * Local (device-only) drafts for the legal editors.
 *
 * The tenant-level legal documents have no draft state in the backend: the DPA
 * endpoint stamps a new PUBLISHED version on every write, and imprint/privacy are
 * single content columns. Until server-side drafts exist, saving a draft keeps the
 * work in this browser so an admin can stop mid-text without either losing it or
 * being forced to publish an unfinished legal document.
 *
 * The scope must be built from the OPAQUE user id, never from a username or email —
 * same rule as the help-snackbar dismissal keys next door.
 */

export interface LegalDraft {
    /** The complete content map (language -> HTML) as it stood when saved. */
    content: Record<string, string>;
    /**
     * The consent sentence map (language -> plain text) that belongs to this draft
     * of the data-protection policy (ADR-021 decision 4 — the consent text is a
     * FIELD of the policy). Kept in the same record so "save draft" cannot store
     * half of what the admin sees and report success. `undefined` on documents
     * that have no consent field (imprint, DPA) and on drafts written before it.
     */
    consent?: Record<string, string>;
    /** ISO timestamp of the save, shown to the admin. */
    savedAt: string;
    /** Identifies an individual save, even when two tabs save in the same millisecond. */
    revision?: string;
    /**
     * The published version the draft was written against (the DPA's activation date).
     * When a newer version has been published since, the UI warns instead of letting a
     * stale draft quietly overwrite a newer legal text.
     */
    baseVersionId?: string;
}

export type LegalDraftDocument = 'dpa' | 'imprint' | 'privacy';

const DRAFT_KEY_PREFIX = 'oriso-admin.legal.draft';

/** Storage key for one document in one tenant/user scope (`<tenantId>:<userId>`). */
export const legalDraftKey = (document: LegalDraftDocument, scope: string | undefined): string | undefined =>
    scope ? `${DRAFT_KEY_PREFIX}.${document}.${scope}` : undefined;

const isContentMap = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value);

/** A stored optional marker counts only when it is text; anything else reads as absent. */
const isText = (value: unknown): value is string => typeof value === 'string';

/** Reads the stored draft; anything unreadable or malformed is treated as "no draft". */
export const readLegalDraft = (key: string | undefined): LegalDraft | undefined => {
    if (!key) {
        return undefined;
    }
    let raw: string | null;
    try {
        raw = window.localStorage.getItem(key);
    } catch {
        // Private mode / storage disabled: behave as if no draft was ever saved.
        return undefined;
    }
    if (!raw) {
        return undefined;
    }
    try {
        const parsed = JSON.parse(raw);
        if (!isContentMap(parsed) || !isContentMap(parsed.content) || typeof parsed.savedAt !== 'string') {
            return undefined;
        }
        // Only string entries reach the editor — a stored non-string would render as "[object Object]".
        const onlyStrings = (map: Record<string, unknown>): Record<string, string> =>
            Object.fromEntries(Object.entries(map).filter(([, entry]) => typeof entry === 'string')) as Record<
                string,
                string
            >;
        return {
            content: onlyStrings(parsed.content),
            consent: isContentMap(parsed.consent) ? onlyStrings(parsed.consent) : undefined,
            savedAt: parsed.savedAt,
            revision: isText(parsed.revision) ? parsed.revision : undefined,
            baseVersionId: isText(parsed.baseVersionId) ? parsed.baseVersionId : undefined,
        };
    } catch {
        return undefined;
    }
};

/**
 * Stores the draft. A missing key (unknown user) writes nothing rather than a shared
 * draft. Returns the record written by this save, or undefined if storage refused it.
 */
export const writeLegalDraft = (
    key: string | undefined,
    content: Record<string, string>,
    baseVersionId?: string,
    consent?: Record<string, string>,
): LegalDraft | undefined => {
    if (!key) {
        return undefined;
    }
    try {
        const draft: LegalDraft = {
            content,
            consent,
            savedAt: new Date().toISOString(),
            revision: crypto.getRandomValues(new Uint32Array(4)).join('-'),
            baseVersionId,
        };
        window.localStorage.setItem(key, JSON.stringify(draft));
        return draft;
    } catch {
        // Quota exceeded / storage disabled: the draft is NOT kept, and the caller
        // has to say so rather than showing a success message.
        return undefined;
    }
};

/**
 * Removes the draft (discarded by the admin, or superseded by a successful publish).
 * Returns whether it is really gone: a failed removal that the UI treats as success
 * would resurrect the draft on the next load.
 */
export const clearLegalDraft = (key: string | undefined): boolean => {
    if (!key) {
        return false;
    }
    try {
        window.localStorage.removeItem(key);
        return true;
    } catch {
        return false;
    }
};

/** Storage key and record a publish hands to its mutation so the cleanup survives unmounting. */
export interface PublishedDraftClaim {
    key: string;
    draft: LegalDraft;
}

/** What a publish observed when it tried to remove the draft it published. */
export type PublishedDraftRemoval = 'cleared' | 'absent' | 'changed' | 'failed';

/**
 * Removes the stored draft only if it is still the record that was published.
 * Another tab may have saved a newer draft meanwhile; that one must survive.
 * Drafts written before revision ids existed compare by their whole record.
 */
export const clearLegalDraftIfUnchanged = (key: string | undefined, published: LegalDraft): PublishedDraftRemoval => {
    const stored = readLegalDraft(key);
    if (!stored) return 'absent';
    const unchanged = published.revision
        ? stored.revision === published.revision
        : JSON.stringify(stored) === JSON.stringify(published);
    if (!unchanged) return 'changed';
    return clearLegalDraft(key) ? 'cleared' : 'failed';
};
