import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { FETCH_ERRORS } from '../api/fetchData';
import { settingsSaveErrorKey } from './settingsSaveErrorKey';

const localeKeys = (locale: string): Record<string, string> =>
    JSON.parse(readFileSync(resolve(__dirname, `../locales/${locale}/translation.json`), 'utf8'));

describe('settingsSaveErrorKey', () => {
    it.each([
        [new Error(FETCH_ERRORS.CONFLICT), 'globalSettings.deletion.error.conflict'],
        [new Error(FETCH_ERRORS.BAD_REQUEST), 'globalSettings.deletion.error.invalid'],
        [new Error(FETCH_ERRORS.FORBIDDEN), 'globalSettings.deletion.error.forbidden'],
        [new Error('anything else'), 'globalSettings.deletion.error.generic'],
        [new Response(null, { status: 500 }), 'globalSettings.deletion.error.generic'],
        ['not an error', 'globalSettings.deletion.error.generic'],
    ])('maps %s to %s', (error, key) => {
        expect(settingsSaveErrorKey('globalSettings.deletion', error)).toBe(key);
    });

    it.each(
        ['deletion', 'accountInactivity', 'sessionPolicy', 'temporaryAccounts'].flatMap((store) =>
            ['de', 'en'].flatMap((locale) =>
                ['conflict', 'invalid', 'forbidden', 'generic'].map((reason) => [
                    locale,
                    `globalSettings.${store}.error.${reason}`,
                ]),
            ),
        ),
    )('has the %s text %s', (locale, key) => {
        expect(localeKeys(locale)[key]).toBeTruthy();
    });
});
