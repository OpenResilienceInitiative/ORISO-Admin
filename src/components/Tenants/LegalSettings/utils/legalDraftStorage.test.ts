import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import {
    clearLegalDraft,
    clearLegalDraftIfUnchanged,
    legalDraftKey,
    readLegalDraft,
    writeLegalDraft,
} from './legalDraftStorage';

const key = legalDraftKey('dpa', '1:user-abc');

afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
});

describe('legalDraftKey', () => {
    it('namespaces by document and scope', () => {
        expect(legalDraftKey('dpa', '1:user-abc')).toBe('oriso-admin.legal.draft.dpa.1:user-abc');
        expect(legalDraftKey('imprint', '2:user-xyz')).toBe('oriso-admin.legal.draft.imprint.2:user-xyz');
    });
});

describe('readLegalDraft', () => {
    it('returns undefined when nothing was stored', () => {
        expect(readLegalDraft(key)).toBeUndefined();
    });

    it('returns undefined for an unreadable key', () => {
        expect(readLegalDraft(undefined)).toBeUndefined();
    });

    it('ignores malformed JSON instead of throwing', () => {
        window.localStorage.setItem(key, 'not json');
        expect(readLegalDraft(key)).toBeUndefined();
    });

    it('ignores a stored value whose shape is not a draft', () => {
        window.localStorage.setItem(key, JSON.stringify({ content: 'a string', savedAt: '2026-08-12T10:00:00.000Z' }));
        expect(readLegalDraft(key)).toBeUndefined();
    });

    it('drops non-string content entries rather than feeding them to the editor', () => {
        window.localStorage.setItem(
            key,
            JSON.stringify({ content: { de: '<p>ok</p>', en: 42 }, savedAt: '2026-08-12T10:00:00.000Z' }),
        );
        expect(readLegalDraft(key)?.content).toEqual({ de: '<p>ok</p>' });
    });

    it('reads back the consent map and applies the same string filter to it', () => {
        window.localStorage.setItem(
            key,
            JSON.stringify({
                content: { de: '<p>ok</p>' },
                consent: { de: 'Satz mit {{legal_links}}', en: 7 },
                savedAt: '2026-08-12T10:00:00.000Z',
            }),
        );
        expect(readLegalDraft(key)?.consent).toEqual({ de: 'Satz mit {{legal_links}}' });
    });

    it('treats a draft without a consent map as "no consent stored", not as an empty one', () => {
        window.localStorage.setItem(
            key,
            JSON.stringify({ content: { de: '<p>ok</p>' }, savedAt: '2026-08-12T10:00:00.000Z' }),
        );
        expect(readLegalDraft(key)?.consent).toBeUndefined();
    });

    it('survives a localStorage that throws (private mode)', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('denied');
        });
        expect(readLegalDraft(key)).toBeUndefined();
    });
});

describe('writeLegalDraft', () => {
    it('round-trips content, timestamp and the base version', () => {
        writeLegalDraft(key, { de: '<p>Entwurf</p>' }, '2026-08-01T09:00:00.000Z');
        const draft = readLegalDraft(key);
        expect(draft?.content).toEqual({ de: '<p>Entwurf</p>' });
        expect(draft?.baseVersionId).toBe('2026-08-01T09:00:00.000Z');
        expect(Number.isNaN(Date.parse(draft!.savedAt))).toBe(false);
    });

    it('round-trips the consent map with the body it belongs to', () => {
        writeLegalDraft(key, { de: '<p>Entwurf</p>' }, undefined, { de: 'Satz mit {{legal_links}}' });
        expect(readLegalDraft(key)?.consent).toEqual({ de: 'Satz mit {{legal_links}}' });
    });

    it('does nothing without a key, so an unknown user never writes a shared draft', () => {
        expect(writeLegalDraft(undefined, { de: '<p>Entwurf</p>' })).toBeUndefined();
        expect(window.localStorage.length).toBe(0);
    });

    it('reports failure instead of throwing when storage is full or disabled', () => {
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('quota');
        });
        expect(writeLegalDraft(key, { de: '<p>Entwurf</p>' })).toBeUndefined();
    });

    it('returns the exact revision written by this save', () => {
        const saved = writeLegalDraft(key, { de: '<p>Entwurf</p>' });
        expect(saved?.revision).toBeTruthy();
        expect(saved).toEqual(readLegalDraft(key));
    });
});

describe('clearLegalDraft', () => {
    it('removes a stored draft', () => {
        writeLegalDraft(key, { de: '<p>Entwurf</p>' });
        clearLegalDraft(key);
        expect(readLegalDraft(key)).toBeUndefined();
    });

    it('reports failure when the removal is refused, so the UI can keep showing the draft', () => {
        vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
            throw new Error('denied');
        });
        expect(clearLegalDraft(key)).toBe(false);
    });
});

describe('clearLegalDraftIfUnchanged (#1724)', () => {
    it('removes the published revision', () => {
        const published = writeLegalDraft(key, { de: '<p>DE</p>' })!;
        expect(clearLegalDraftIfUnchanged(key, published)).toBe('cleared');
        expect(readLegalDraft(key)).toBeUndefined();
    });

    it('keeps a newer revision', () => {
        const published = writeLegalDraft(key, { de: '<p>alt</p>' })!;
        writeLegalDraft(key, { de: '<p>neu</p>' });
        expect(clearLegalDraftIfUnchanged(key, published)).toBe('changed');
        expect(readLegalDraft(key)?.content).toEqual({ de: '<p>neu</p>' });
    });

    it('reports an already removed draft as absent', () => {
        const published = writeLegalDraft(key, { de: '<p>DE</p>' })!;
        clearLegalDraft(key);
        expect(clearLegalDraftIfUnchanged(key, published)).toBe('absent');
    });

    it('compares a draft saved before revision ids existed by its whole record', () => {
        window.localStorage.setItem(
            key,
            JSON.stringify({ content: { de: '<p>DE</p>' }, savedAt: '2026-07-01T10:00:00Z' }),
        );
        const legacy = readLegalDraft(key)!;
        expect(clearLegalDraftIfUnchanged(key, { ...legacy, content: { de: '<p>other</p>' } })).toBe('changed');
        expect(clearLegalDraftIfUnchanged(key, legacy)).toBe('cleared');
    });

    it('reports a failed removal', () => {
        const published = writeLegalDraft(key, { de: '<p>DE</p>' })!;
        vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
            throw new Error('denied');
        });
        expect(clearLegalDraftIfUnchanged(key, published)).toBe('failed');
    });
});
