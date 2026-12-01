import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AvatarSetPicker } from '../../../../AvatarSetPicker';
import {
    type AvatarSetId,
    type AvatarSetSelection,
    avatarSetSelectionFromTheming,
    avatarSetSelectionsEqual,
} from '../../../../AvatarSetPicker/avatarSets';
import { M3Button } from '../../../../M3Button';
import { useTenantAppearanceFormData } from '../../../../../hooks/useTenantAppearanceFormData';
import { usePublicTenantData } from '../../../../../hooks/usePublicTenantData.hook';
import styles from './styles.module.scss';

const PLATFORM_TENANT_ID = '0';

/**
 * Avatar-Sets tile of the appearance tab (ORISO-Admin#1527, checkpoints 4 and 7).
 *
 * The pills start on the effective sets (the Träger's own choice, else the platform's, else the
 * animals) and that choice is marked "aktuell". Saving writes both audiences as this tenant's own
 * choice; the tenant service gates the write with the Träger appearance permission.
 */
export const AvatarSets = ({ tenantId, readOnly = false }: { tenantId: string; readOnly?: boolean }) => {
    const { t } = useTranslation();
    const { data, mutate, isPending, isError } = useTenantAppearanceFormData(tenantId, { ownOverrides: true });
    const { data: effective } = usePublicTenantData(tenantId);
    // The public read is the effective one (own choice, else the platform's); the own read is the fallback
    // when the public read has not answered or belongs to another tenant.
    const effectiveTheming = String(effective?.id) === tenantId ? effective?.theming : undefined;
    const fetched = avatarSetSelectionFromTheming(effectiveTheming ?? data?.theming);
    // After a save the public read refetches in the background; until it answers, the saved sets
    // stand in for it, so the pills do not flash back to the old choice. Once the read shows the saved
    // sets, the override is dropped, so a later server change stays authoritative.
    const [saved, setSaved] = useState<{
        tenantId: string;
        selection: AvatarSetSelection;
        before: AvatarSetSelection;
    }>();
    if (saved && saved.tenantId === tenantId && avatarSetSelectionsEqual(saved.selection, fetched)) {
        setSaved(undefined);
    }
    const current =
        saved && saved.tenantId === tenantId && avatarSetSelectionsEqual(saved.before, fetched)
            ? saved.selection
            : fetched;
    // Editable only once the shown sets are the real ones: the effective read for this tenant has
    // answered, or the tenant chose both sets itself. Otherwise the pills would show the fallback
    // animals, and a change in one row would save animals as an explicit choice for the other row.
    const ownChoseBoth = !!data?.theming?.avatarSetAskers && !!data?.theming?.avatarSetCounsellors;
    // The platform tenant has no parent: its own read is the effective one (unset reads as the animals),
    // and it has no public by-ID read to wait for.
    const isPlatform = tenantId === PLATFORM_TENANT_ID;
    const setsKnown = isPlatform || effectiveTheming !== undefined || ownChoseBoth;
    const locked = readOnly || !data || !setsKnown || isError;
    // The public read answers a failure with an empty tenant (no id); without the own choice of both
    // sets, the effective sets then stay unknown.
    const effectiveFailed = effective !== undefined && effective.id === undefined;
    const status = (() => {
        if (isError) return 'error' as const;
        if (data && setsKnown) return undefined;
        return effectiveFailed ? ('error' as const) : ('loading' as const);
    })();
    const [draft, setDraft] = useState<AvatarSetSelection | undefined>();
    // Client-side navigation to another tenant reuses this component: its unsaved and just-saved
    // choices belong to the previous tenant and are dropped.
    const [stateTenantId, setStateTenantId] = useState(tenantId);
    // The tenant shown now, read by a save that finishes later.
    const shownTenantId = useRef(tenantId);
    shownTenantId.current = tenantId;
    if (stateTenantId !== tenantId) {
        setStateTenantId(tenantId);
        setDraft(undefined);
        setSaved(undefined);
    }
    const value = draft ?? current;
    const dirty = draft !== undefined && !avatarSetSelectionsEqual(draft, current);

    const footer =
        dirty && !locked ? (
            <div className={styles.actions}>
                <M3Button variant="text" disabled={isPending} onClick={() => setDraft(undefined)}>
                    {t('card.edit.cancel')}
                </M3Button>
                <M3Button
                    variant="filled"
                    loading={isPending}
                    onClick={() => {
                        if (locked) return;
                        const submitted = value;
                        const submittedTenantId = tenantId;
                        const before = fetched;
                        mutate(
                            {
                                theming: {
                                    // The picker offers advice seekers no initials (AVATAR_SETS_BY_AUDIENCE).
                                    avatarSetAskers: submitted.askers as Exclude<AvatarSetId, 'initials'>,
                                    avatarSetCounsellors: submitted.counsellors,
                                },
                            },
                            {
                                onSuccess: () => {
                                    // Another tenant opened meanwhile: its form is not this save's.
                                    if (shownTenantId.current !== submittedTenantId) return;
                                    setSaved({ tenantId: submittedTenantId, selection: submitted, before });
                                    setDraft((open) =>
                                        open && avatarSetSelectionsEqual(open, submitted) ? undefined : open,
                                    );
                                },
                            },
                        );
                    }}
                >
                    {t('card.edit.save')}
                </M3Button>
            </div>
        ) : undefined;

    return (
        <AvatarSetPicker
            value={value}
            // Nothing is marked "aktuell" until the effective sets are known (read pending or failed).
            current={status ? undefined : current}
            // Locked while a save is in flight, so a newer change cannot be dropped by its success.
            readOnly={locked || isPending}
            onChange={setDraft}
            footer={footer}
            primaryColor={effectiveTheming?.primaryColor ?? data?.theming?.primaryColor}
            status={status}
        />
    );
};
