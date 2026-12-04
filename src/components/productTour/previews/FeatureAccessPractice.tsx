import { useState } from 'react';
import PauseCircleOutlineIcon from '@mui/icons-material/PauseCircleOutlineOutlined';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutlineOutlined';
import VideoCallOutlinedIcon from '@mui/icons-material/VideoCallOutlined';
import { useTranslation } from 'react-i18next';
import { M3Button } from '../../M3Button';
import { PermissionPolicyControl } from '../../PermissionPolicyControl/PermissionPolicyControl';
import {
    DEFAULT_PERMISSION_SETTINGS,
    resolvePermissionPolicy,
} from '../../Tenants/AppSettings/PermissionsSettings/permissionsSettingsUtils';
import type { PolicyValue } from '../../../types/permissionPolicy';
import styles from './tourPreview.module.scss';

const copy = 'productTour.preview.featureAccess';
const videoField = 'practice-video-calls';
const noRestrictions: ReadonlySet<string> = new Set();
const defaultPlatform: PolicyValue<boolean> = {
    value: DEFAULT_PERMISSION_SETTINGS.featureVideoCallsOneOnOneChatsEnabled,
    mode: 'SUGGESTED',
};

/** Project the response a level gets when the platform or Träger policy changes in the exercise. */
const inherit = (parent: PolicyValue<boolean>, own?: PolicyValue<boolean>) => {
    const policy = own && parent.mode !== 'ENFORCED' ? { ...own, inherited: false } : { ...parent, inherited: true };
    return resolvePermissionPolicy({ [videoField]: policy }, videoField, parent.value, noRestrictions);
};

const MailCounselling = () => {
    const { t } = useTranslation();
    const [platform, setPlatform] = useState(defaultPlatform);
    const [ownTenant, setOwnTenant] = useState<PolicyValue<boolean>>();
    const [ownAgency, setOwnAgency] = useState<PolicyValue<boolean>>();
    const tenant = inherit(platform, ownTenant);
    const agency = inherit(tenant, ownAgency);
    const levels = [
        { level: 'platform', policy: platform, onChange: setPlatform, reset: undefined },
        { level: 'tenant', policy: tenant, onChange: setOwnTenant, reset: () => setOwnTenant(undefined) },
        { level: 'agency', policy: agency, onChange: setOwnAgency, reset: () => setOwnAgency(undefined) },
    ] as const;

    return (
        <>
            <p className={styles.note}>{t(`${copy}.mailTask`)}</p>
            <div className={styles.stack}>
                {levels.map(({ level, policy, onChange, reset }) => (
                    <fieldset className={styles.tryIt} key={level}>
                        <legend className={styles.practiceHeading}>{t(`${copy}.${level}`)}</legend>
                        <PermissionPolicyControl
                            featureKey={videoField}
                            label={t(`${copy}.videoFeature`)}
                            policy={policy}
                            level={level}
                            onChange={onChange}
                            compact
                        />
                        {level !== 'platform' && (
                            <>
                                <p className={styles.note}>
                                    {t(`${copy}.${policy.inherited ? 'inherited' : 'own'}.${policy.mode}`)}
                                </p>
                                {level === 'agency' && (
                                    <output className={styles.result} aria-label={t(`${copy}.mailResult`)}>
                                        <VideoCallOutlinedIcon aria-hidden />
                                        {t(`${copy}.${policy.value ? 'videoOn' : 'videoOff'}`)}
                                    </output>
                                )}
                                {!policy.inherited && reset && (
                                    <div className={styles.actions}>
                                        <M3Button onClick={reset}>{t(`${copy}.useParent`)}</M3Button>
                                    </div>
                                )}
                            </>
                        )}
                    </fieldset>
                ))}
            </div>
            <p className={styles.note}>{t(`${copy}.mailHistory`)}</p>
        </>
    );
};

const LiveChat = () => {
    const { t } = useTranslation();
    const [linkActive, setLinkActive] = useState(false);
    const [chat, setChat] = useState<'idle' | 'running' | 'ended'>('idle');
    const running = chat === 'running';
    const statusKey = { idle: 'chatIdle', running: 'chatRunning', ended: 'chatEnded' }[chat];

    return (
        <>
            <p className={styles.note}>{t(`${copy}.liveTask`)}</p>
            <div className={styles.tryIt}>
                <h3 className={styles.practiceHeading}>{t(`${copy}.sampleLink`)}</h3>
                <p className={styles.note} aria-live="polite">
                    {t(`${copy}.${linkActive ? 'linkActive' : 'linkInactive'}`)}
                </p>
                <div className={styles.actions}>
                    <M3Button
                        variant="tonal"
                        icon={linkActive ? <PauseCircleOutlineIcon /> : <PlayCircleOutlineIcon />}
                        onClick={() => setLinkActive(!linkActive)}
                    >
                        {t(`${copy}.${linkActive ? 'deactivateLink' : 'activateLink'}`)}
                    </M3Button>
                </div>
            </div>
            <div className={styles.tryIt}>
                <h3 className={styles.practiceHeading}>{t(`${copy}.guestView`)}</h3>
                <output className={styles.result}>{t(`${copy}.${statusKey}`)}</output>
                <div className={styles.actions}>
                    {running ? (
                        <M3Button variant="outlined" onClick={() => setChat('ended')}>
                            {t(`${copy}.endChat`)}
                        </M3Button>
                    ) : (
                        <M3Button variant="filled" disabled={!linkActive} onClick={() => setChat('running')}>
                            {t(`${copy}.startChat`)}
                        </M3Button>
                    )}
                </div>
            </div>
            <p className={styles.note}>{t(`${copy}.mailHistory`)}</p>
        </>
    );
};

export const FeatureAccessPractice = ({ mode, onSkip }: { mode: 'mail' | 'live'; onSkip?: () => void }) => {
    const { t } = useTranslation();
    return (
        <div className={styles.stack}>
            {mode === 'mail' ? <MailCounselling /> : <LiveChat />}
            {onSkip && (
                <div className={styles.actions}>
                    <M3Button onClick={onSkip}>{t(`${copy}.skip`)}</M3Button>
                </div>
            )}
        </div>
    );
};
