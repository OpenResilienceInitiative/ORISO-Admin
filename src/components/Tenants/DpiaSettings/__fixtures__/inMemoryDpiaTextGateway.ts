import type { DpiaTextDocument, DpiaTextGateway } from '../api/dpiaTextGateway';
import { hasDpiaText } from '../utils/dpiaSections';

/** Stateful stand-in for the DPIA endpoint, for stories and tests. */
export const createInMemoryDpiaTextGateway = (seed: Partial<DpiaTextDocument> = {}): DpiaTextGateway => {
    let stored: DpiaTextDocument = {
        texts: seed.texts ?? {},
        statusBySection: seed.statusBySection ?? {},
    };

    return {
        load: async () => stored,
        save: async (texts, publish) => {
            const previous = stored;
            const statusBySection: DpiaTextDocument['statusBySection'] = { ...previous.statusBySection };
            Object.entries(texts).forEach(([id, html]) => {
                if (publish) {
                    // Publish is a whole-document action: every section that currently carries
                    // text is finalised, whether or not it was touched in THIS save.
                    if (hasDpiaText(html)) {
                        statusBySection[id] = 'PUBLISHED';
                    } else if (html !== previous.texts[id]) {
                        // Cleared to empty as part of this publish: drop any stale PUBLISHED
                        // status instead of leaving a badge on text that no longer exists.
                        delete statusBySection[id];
                    }
                } else if (html !== previous.texts[id]) {
                    // Draft save: demote only the section(s) whose stored HTML actually changed.
                    // `texts` also carries every OTHER section's current content along for the
                    // ride (see the interface doc) — those must keep their existing status. A
                    // missing entry means DRAFT.
                    delete statusBySection[id];
                }
            });
            stored = { texts: { ...previous.texts, ...texts }, statusBySection };
            return stored;
        },
    };
};
