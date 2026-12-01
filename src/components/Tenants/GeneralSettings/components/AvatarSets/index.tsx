import { useState } from 'react';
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

/**
 * Avatar-Sets tile of the appearance tab (ORISO-Admin#1527, checkpoints 4 and 7).
 *
 * The pills start on the effective sets (the Träger's own choice, else the platform's, else the
 * animals) and that choice is marked "aktuell". Saving writes both audiences as this tenant's own
 * choice; the tenant service gates the write with the Träger appearance permission.
 */
export const AvatarSets = ({ tenantId, readOnly = false }: { tenantId: string; readOnly?: boolean }) => {
    const { t } = useTranslation();
    const { data, mutate, isPending } = useTenantAppearanceFormData(tenantId, { ownOverrides: true });
    const { data: effective } = usePublicTenantData(tenantId);
    // The public read is the effective one (own choice, else the platform's); the own read is the fallback
    // when the public read has not answered or belongs to another tenant.
    const effectiveTheming = String(effective?.id) === tenantId ? effective?.theming : undefined;
    const current = avatarSetSelectionFromTheming(effectiveTheming ?? data?.theming);
    // Editable only once the shown sets are the real ones: the effective read for this tenant has
    // answered, or the tenant chose both sets itself. Otherwise the pills would show the fallback
    // animals, and a change in one row would save animals as an explicit choice for the other row.
    const ownChoseBoth = !!data?.theming?.avatarSetAskers && !!data?.theming?.avatarSetCounsellors;
    const setsKnown = effectiveTheming !== undefined || ownChoseBoth;
    const [draft, setDraft] = useState<AvatarSetSelection | undefined>();
    const value = draft ?? current;
    const dirty = draft !== undefined && !avatarSetSelectionsEqual(draft, current);

    const footer = dirty ? (
        <div className={styles.actions}>
            <M3Button variant="text" onClick={() => setDraft(undefined)}>
                {t('card.edit.cancel')}
            </M3Button>
            <M3Button
                variant="filled"
                loading={isPending}
                onClick={() =>
                    mutate(
                        {
                            theming: {
                                // The picker offers advice seekers no initials (AVATAR_SETS_BY_AUDIENCE).
                                avatarSetAskers: value.askers as Exclude<AvatarSetId, 'initials'>,
                                avatarSetCounsellors: value.counsellors,
                            },
                        },
                        { onSuccess: () => setDraft(undefined) },
                    )
                }
            >
                {t('card.edit.save')}
            </M3Button>
        </div>
    ) : undefined;

    return (
        <AvatarSetPicker
            value={value}
            current={current}
            readOnly={readOnly || !data || !setsKnown}
            onChange={setDraft}
            footer={footer}
        />
    );
};
