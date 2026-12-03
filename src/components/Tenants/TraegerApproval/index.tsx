import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { approveTenant } from '../../../api/tenant/approveTenant';
import { HintText } from '../../HintText';

export interface TraegerApprovalProps {
    tenantId: number | string;
    /** `false` while the Träger from public onboarding waits; `true`/missing (older backend) shows nothing. */
    approved?: boolean | null;
    /** Only the platform administrator may approve (TenantService refuses everyone else). */
    canApprove: boolean;
    onApproved?: () => void;
}

/**
 * T-W12: a Träger from public onboarding waits for the platform operator. Until it is approved its
 * Beratungsstellen are not offered to askers, while the Träger itself can already be set up.
 */
export const TraegerApproval = ({ tenantId, approved, canApprove, onApproved }: TraegerApprovalProps) => {
    const { t } = useTranslation();
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);

    if (approved !== false) {
        return null;
    }

    const approve = async () => {
        setSaving(true);
        setFailed(false);
        try {
            await approveTenant(tenantId);
            onApproved?.();
        } catch {
            setFailed(true);
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <HintText
                title={t('traegerApproval.title')}
                actions={
                    canApprove
                        ? [{ label: t('traegerApproval.approve'), onClick: approve, disabled: saving }]
                        : undefined
                }
            >
                {t(canApprove ? 'traegerApproval.waitingPlatform' : 'traegerApproval.waitingTraeger')}
            </HintText>
            {failed && (
                <HintText tone="error" role="alert">
                    {t('traegerApproval.failed')}
                </HintText>
            )}
        </>
    );
};
