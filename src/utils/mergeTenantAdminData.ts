import mergeWith from 'lodash.mergewith';
import { TenantAdminData } from '../types/TenantAdminData';

/**
 * Legal language maps are snapshots: a published draft that no longer has a language or a
 * consent entry must replace the stored map, or a deep merge would restore the removed wording.
 */
const REPLACED_CONTENT_MAPS = ['impressum', 'privacy', 'privacyConsent'] as const;

export const mergeTenantAdminData = (
    currentTenantData: TenantAdminData | undefined,
    formData: Partial<TenantAdminData>,
): TenantAdminData => {
    const base = currentTenantData ?? ({} as TenantAdminData);
    const tmp = {
        ...base,
        content: { ...(base.content ?? {}) },
    };
    // mergeWith writes into its destination; without a copy a partial map would edit the caller's cache.
    REPLACED_CONTENT_MAPS.forEach((key) => {
        const existing = (tmp.content as Record<string, unknown>)[key];
        if (existing && typeof existing === 'object') {
            (tmp.content as Record<string, unknown>)[key] = { ...(existing as Record<string, unknown>) };
        }
    });

    Object.keys(tmp.content).forEach((key) => {
        if (typeof tmp.content[key] === 'boolean') {
            delete tmp.content[key];
        }
    });

    const finalData = mergeWith(tmp, formData, (objValue, srcValue) => {
        return objValue instanceof Array ? srcValue : undefined;
    }) as TenantAdminData;

    const formContent = formData.content as Record<string, unknown> | undefined;
    if (finalData.content && formContent) {
        REPLACED_CONTENT_MAPS.forEach((key) => {
            const replacement = formContent[key];
            if (replacement && typeof replacement === 'object') {
                (finalData.content as Record<string, unknown>)[key] = { ...(replacement as Record<string, unknown>) };
            }
        });
    }

    if (finalData.content) {
        Object.keys(finalData.content).forEach((key) => {
            delete finalData.content[key]?.translate;
        });
    }

    return finalData;
};

/** A stored SMTP block that may still carry the retired e-mail accent colour. */
type RetiredSmtpFields = NonNullable<NonNullable<TenantAdminData['settings']>['smtp']> & {
    emailThemeColor?: string | null;
};

/** Normalize only the invalid read-model echo; local cache merges retain the original shape. */
export const serializeTenantAdminDataUpdate = (
    currentTenantData: TenantAdminData | undefined,
    formData: Partial<TenantAdminData>,
): string => {
    const payload = mergeTenantAdminData(currentTenantData, formData);
    if (formData.settings?.smtpMode === 'PLATFORM' && formData.settings.smtp) {
        // The SMTP editor explicitly projects PLATFORM to a disabled transport only.
        // Deep-merging would restore the stored OWN server fields.
        // Mode-only and unrelated updates keep their normal preservation behaviour.
        payload.settings = { ...payload.settings, smtp: { ...formData.settings.smtp } };
    }
    const storedSmtp: RetiredSmtpFields | undefined = payload.settings?.smtp;
    if (storedSmtp && storedSmtp.emailThemeColor !== undefined) {
        // Retired (ORISO-Frontend#2926): mails take the Träger's dark accent. Never echo a stored
        // legacy value back, so it disappears on the next save.
        const smtp: RetiredSmtpFields = { ...storedSmtp };
        delete smtp.emailThemeColor;
        payload.settings = { ...payload.settings, smtp };
    }
    if (
        !Object.prototype.hasOwnProperty.call(formData, 'licensing') &&
        payload.licensing?.allowedNumberOfUsers === null &&
        Object.keys(payload.licensing).length === 1
    ) {
        // The existing null quota stays null when licensing is omitted. Never omit a populated quota.
        delete payload.licensing;
    }
    return JSON.stringify(payload);
};
