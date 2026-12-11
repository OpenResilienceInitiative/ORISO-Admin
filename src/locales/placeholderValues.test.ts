import { describe, expect, it } from 'vite-plus/test';
import manualEnglish from '../../scripts/en-translations-manual.json';

/**
 * ORISO-Admin#872: a bulk rewrite wrote the editing instruction "keep" into the
 * locale files instead of leaving the wording alone, and admins read "keep".
 * `scripts/en-translations-manual.json` is checked too, because the sync script
 * copies it over the English locale.
 */
// A capitalised "Keep" or "Unchanged" stays allowed: both can be real button or status labels.
const EDIT_NOTE = /^\W*(keep|KEEP|unchanged|UNCHANGED)( (as is|wording|unchanged))?\W*$/;
const TODO_MARKER = /^\W*(todo|tbd|fixme|xxx)\W*$/i;
const isPlaceholder = (value: string) => EDIT_NOTE.test(value) || TODO_MARKER.test(value);

const localeFiles = import.meta.glob('./*/*.json', { eager: true, import: 'default' });

const placeholdersIn = (value: unknown, path: string): string[] => {
    if (typeof value === 'string') return isPlaceholder(value) ? [`${path} = "${value}"`] : [];
    if (!value || typeof value !== 'object') return [];
    return Object.entries(value).flatMap(([key, child]) => placeholdersIn(child, `${path}: ${key}`));
};

describe('locale files hold wording, not editing placeholders', () => {
    it('finds the locale files', () => {
        expect(Object.keys(localeFiles)).toContain('./de/translation.json');
        expect(Object.keys(localeFiles)).toContain('./en/translation.json');
    });

    it.each(Object.entries({ ...localeFiles, 'scripts/en-translations-manual.json': manualEnglish }))(
        '%s',
        (file, content) => {
            expect(placeholdersIn(content, file)).toEqual([]);
        },
    );
});
