import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import de from './de/translation.json';
import en from './en/translation.json';

const SRC = join(process.cwd(), 'src');

const sourceFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return sourceFiles(path);
        return /\.tsx?$/.test(entry.name) && !/\.(test|stories)\./.test(entry.name) ? [path] : [];
    });

/** `message: t('…')`, `new Error(t('…'))`, `errorKey = '…'` and the upload messages. */
const PATTERNS = [
    /(?:message:|new Error\()\s*(?:String\()?t\(\s*'([^'$]+)'/g,
    /'((?:message\.error|form\.errors|agency\.postcode|serviceNotices)\.[A-Za-z0-9_.]+)'/g,
    /t\(\s*'(dpaPending\.[A-Za-z0-9_.]+)'/g,
];

const usedKeys = [
    ...new Set(
        sourceFiles(SRC).flatMap((file) => {
            const source = readFileSync(file, 'utf8');
            return PATTERNS.flatMap((pattern) => [...source.matchAll(pattern)].map((match) => match[1]));
        }),
    ),
];

/** Keys that only prefix a longer key (`serviceNotices.errors`) are not messages themselves. */
const isPrefix = (key: string) => Object.keys(de).some((other) => other.startsWith(`${key}.`)) && !(key in de);

describe('validation message keys', () => {
    it('finds the keys it is meant to guard', () => {
        expect(usedKeys).toEqual(expect.arrayContaining(['agency.postcode.minimum', 'dpaPending.linkUnavailable']));
    });

    it.each([
        ['de', de as Record<string, string>],
        ['en', en as Record<string, string>],
    ])('all exist in %s', (_language, translations) => {
        expect(usedKeys.filter((key) => !isPrefix(key) && !translations[key]?.trim())).toEqual([]);
    });
});
