import SupervisorAccountOutlinedIcon from '@mui/icons-material/SupervisorAccountOutlined';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PermissionPolicyControl } from '../../../../PermissionPolicyControl/PermissionPolicyControl';
import { useSupervisionPrivacyConfirm } from '../../../../SupervisionPrivacyConfirm';
import { runtimeConfig } from '../../../../../config/runtimeConfig';
import type { PolicyValue } from '../../../../../types/permissionPolicy';
import { APP_ONLY_HINT_KEY } from '../chatTypeCards';
import { SUPERVISION_HELP } from '../help';
import { ChatFeaturesDialog, type ChatFeature } from '../ChatFeaturesDialog';
import { isHiddenByLockAbove, type EffectivePolicy } from '../permissionsSettingsUtils';
import { SectionHelp } from '../SectionHelp';
import { SUPERVISION_FEATURES, SUPERVISION_MASTER } from '../traegerFunctions';
import permissionStyles from '../styles.module.scss';
import { SideChatBox } from './SideChatBox';
import styles from './styles.module.scss';

const multiple = 'featureMultipleSupervisorsEnabled';

export type SideChatProps = {
    level: 'platform' | 'tenant' | 'agency';
    policyOf: (field: string) => EffectivePolicy;
    pending: (field: string) => boolean;
    /** One call per save: the master alone, or every feature changed in the dialog together. */
    onChange: (changes: Record<string, PolicyValue<boolean>>) => void;
};

export const unavailableFeature = (feature: ChatFeature) =>
    feature.requiresCapability === 'mediaAiScan' && !runtimeConfig.mediaAiScanAvailable;

/** What the folded Mail-Beratung tile says about supervision. */
export const supervisionSummaryKey = (masterOn: boolean) =>
    masterOn ? 'tenants.permissions.supervision.summary.on' : 'tenants.permissions.supervision.summary.off';

/** The hints under every side-chat dialog. */
export const SideChatDialogNotes = ({ level }: Pick<SideChatProps, 'level'>) => {
    const { t } = useTranslation();
    return (
        <>
            <p className={permissionStyles.cardDescriptionSecondary}>{t(APP_ONLY_HINT_KEY)}</p>
            {/* Below the platform the unavailable feature is not listed, so it needs no explanation. */}
            {level === 'platform' && !runtimeConfig.mediaAiScanAvailable && (
                <p className={permissionStyles.cardDescriptionSecondary}>
                    {t('tenants.permissions.feature.mediaAiScanUnavailable')}
                </p>
            )}
        </>
    );
};

/**
 * Supervision in the "Zusatzchats" of the Mail-Beratung tile, on every level (Frank, 2026-11-25 and
 * 2026-11-27, ORISO-Admin#1577 / #1561). The box switches supervision on; what the supervision chat
 * offers opens in a dialog, where each feature keeps its own "Anpassbar"/"Vorgabe". Changes in the
 * dialog apply only on "Speichern". Live Chat keeps only its own per-type supervision switch.
 */
export const SupervisionBox = ({ level, policyOf, pending, onChange }: SideChatProps) => {
    const { t } = useTranslation();
    // Each "Konfigurieren" starts a new dialog from the saved values, also if the last one is still closing.
    const [dialogRun, setDialogRun] = useState(0);
    const [configuring, setConfiguring] = useState(false);
    const confirmSupervision = useSupervisionPrivacyConfirm();
    const master = policyOf(SUPERVISION_MASTER);

    const changeMaster = (next: PolicyValue<boolean>) => {
        // OBP 2.1 #107: a supervisor reads along, so switching it on asks about the privacy policy first.
        if (next.value && !master.value)
            confirmSupervision.confirmEnable(() => onChange({ [SUPERVISION_MASTER]: next }));
        else onChange({ [SUPERVISION_MASTER]: next });
    };

    return (
        <SideChatBox
            icon={<SupervisorAccountOutlinedIcon />}
            title={t('tenants.permissions.supervision.title')}
            testId="supervision-box"
            searchTile="tenants.permissions.supervision.title"
            help={<SectionHelp topic={SUPERVISION_HELP} />}
            master={
                <div className={styles.switches}>
                    <PermissionPolicyControl
                        featureKey={SUPERVISION_MASTER}
                        label={t('tenants.permissions.sideChats.activated', {
                            name: t('tenants.permissions.supervision.title'),
                        })}
                        level={level}
                        policy={master}
                        pending={pending(SUPERVISION_MASTER)}
                        onChange={changeMaster}
                    />
                    {!isHiddenByLockAbove(level, policyOf(multiple)) && (
                        <>
                            <PermissionPolicyControl
                                featureKey={multiple}
                                label={t('tenants.permissions.supervision.multiple')}
                                level={level}
                                policy={policyOf(multiple)}
                                pending={pending(multiple)}
                                withoutRule
                                onChange={(value) => onChange({ [multiple]: value })}
                            />
                            <p className={permissionStyles.cardDescriptionSecondary}>
                                {t('tenants.permissions.supervision.multipleHint')}
                            </p>
                        </>
                    )}
                </div>
            }
            description={t('tenants.permissions.supervision.description')}
            configureLabel={t('tenants.permissions.supervision.configure')}
            configureNeedsMaster={t('tenants.permissions.supervision.configureNeedsMaster')}
            masterOn={Boolean(master.value)}
            onConfigure={() => {
                setDialogRun((run) => run + 1);
                setConfiguring(true);
            }}
        >
            {confirmSupervision.dialog}
            {configuring && (
                // The dialog's changes are saved as one request where the page can (#1560).
                <ChatFeaturesDialog
                    key={dialogRun}
                    titleKey="tenants.permissions.supervision.dialogTitle"
                    descriptionKey="tenants.permissions.supervision.dialogDescription"
                    saveKey="tenants.permissions.supervision.save"
                    cancelKey="tenants.permissions.supervision.cancel"
                    icon={<SupervisorAccountOutlinedIcon />}
                    testId="supervision-dialog"
                    features={SUPERVISION_FEATURES}
                    level={level}
                    policyOf={policyOf}
                    pending={pending}
                    unavailableReason={(feature) =>
                        unavailableFeature(feature) ? t('tenants.permissions.feature.notYetAvailable') : null
                    }
                    notes={<SideChatDialogNotes level={level} />}
                    onSave={onChange}
                    onClose={() => setConfiguring(false)}
                />
            )}
        </SideChatBox>
    );
};
