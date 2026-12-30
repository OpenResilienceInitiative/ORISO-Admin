import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { X_REASON } from '../api/fetchData';
import { resolveUserSaveErrorMessageKey, resolveUserSaveFieldError } from './userSaveErrorMessageKey';

const allowed = { canReassignExistingEmail: true };
const notAllowed = { canReassignExistingEmail: false };

const localeKeys = (locale: string): Record<string, string> =>
    JSON.parse(readFileSync(resolve(__dirname, `../locales/${locale}/translation.json`), 'utf8'));

describe('resolveUserSaveErrorMessageKey', () => {
    it.each([
        [X_REASON.USERNAME_NOT_AVAILABLE, 'message.error.USERNAME_NOT_AVAILABLE'],
        [X_REASON.USERNAME_IN_DELETION, 'message.error.USERNAME_IN_DELETION'],
        [X_REASON.PASSWORD_NOT_VALID, 'message.error.PASSWORD_NOT_VALID'],
    ])('maps %s to its own message', (reason, expected) => {
        expect(resolveUserSaveErrorMessageKey(reason, allowed)).toBe(expected);
    });

    it.each([['SOME_REASON_WE_DO_NOT_RENDER'], [null], [undefined], ['']])(
        'defers to the generic message for %s',
        (reason) => {
            expect(resolveUserSaveErrorMessageKey(reason, allowed)).toBeNull();
        },
    );

    it('resolves to a key that exists in every shipped locale', () => {
        const keys = [
            ...Object.values(X_REASON).map((reason) => resolveUserSaveErrorMessageKey(reason, allowed)),
            resolveUserSaveErrorMessageKey(X_REASON.EMAIL_NOT_AVAILABLE, notAllowed),
        ].filter((key): key is string => key !== null);

        expect(keys).toContain('message.error.TENANT_LICENSING_NOT_CONFIGURED');
        ['en', 'de'].forEach((locale) => {
            const translations = localeKeys(locale);
            keys.forEach((key) => expect(translations[key], `${key} missing in ${locale}`).toBeTruthy());
        });
    });
});

describe('resolveUserSaveFieldError', () => {
    it.each([
        ['EMAIL_NOT_AVAILABLE', 'email'],
        ['EMAIL_NOT_VALID', 'email'],
        ['USERNAME_NOT_AVAILABLE', 'username'],
        ['USERNAME_IN_DELETION', 'username'],
        ['USERNAME_NOT_VALID', 'username'],
        ['PASSWORD_NOT_VALID', 'password'],
        ['MISSING_ABSENCE_MESSAGE_FOR_ABSENT_USER', 'absenceMessage'],
        ['SUBDOMAIN_NOT_UNIQUE', 'subdomain'],
        ['SUBDOMAIN_INVALID', 'subdomain'],
    ])('puts %s on the %s field with copy in de and en', (reason, field) => {
        const result = resolveUserSaveFieldError(reason, allowed);
        expect(result?.field).toBe(field);
        ['en', 'de'].forEach((locale) => expect(localeKeys(locale)[result!.messageKey]).toBeTruthy());
    });

    it.each([['NUMBER_OF_LICENSES_EXCEEDED'], ['SOMETHING_ELSE'], [null]])('names no field for %s', (reason) => {
        expect(resolveUserSaveFieldError(reason, allowed)).toBeNull();
    });
});
