import BlockIcon from '@mui/icons-material/Block';
import CheckIcon from '@mui/icons-material/Check';
import LockIcon from '@mui/icons-material/Lock';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { ReactComponent as LockOpenRightFilledIcon } from '../../resources/img/svg/oriso/lock_open_right_filled_20px.svg';
import type { PermissionPolicyMode, PolicyValue } from '../../types/permissionPolicy';
import styles from './styles.module.scss';

type PermissionPolicyControlProps = {
    featureKey: string;
    label: string;
    policy: PolicyValue<boolean>;
    level: 'platform' | 'tenant' | 'agency';
    onChange: (policy: PolicyValue<boolean>) => void;
    pending?: boolean;
    disabled?: boolean;
    supportingText?: string;
    /** Smaller button and label, for settings laid out as compact cards. */
    compact?: boolean;
    /**
     * A setting only one level stores (ORISO-Admin#1577): no lock, because
     * there is no level below to require it from and none above to inherit it from.
     */
    withoutRule?: boolean;
};

type PolicyModeLockProps = {
    /** Name of the setting, for the button's accessible name. */
    label: string;
    mode: PermissionPolicyMode;
    /** A button that switches Vorgabe ↔ Anpassbar; otherwise the status is shown read-only. */
    canSetRule: boolean;
    pending?: boolean;
    onToggle: (mode: PermissionPolicyMode) => void;
};

/**
 * The lock of a setting: closed = Vorgabe for the levels below, open = Anpassbar there. One button
 * that switches the two, or the read-only status where this level cannot set a requirement.
 */
export const PolicyModeLock = ({ label, mode, canSetRule, pending = false, onToggle }: PolicyModeLockProps) => {
    const { t } = useTranslation();
    const enforced = mode === 'ENFORCED';
    const modeText = t(enforced ? 'tenants.permissions.policy.enforced' : 'tenants.permissions.policy.suggestion');
    const modeAction = t(
        enforced ? 'tenants.permissions.policy.makeAdjustable' : 'tenants.permissions.policy.makeRequired',
    );
    const lock = (
        <>
            {enforced ? <LockIcon /> : <LockOpenRightFilledIcon aria-hidden data-icon="lock-open-right-filled" />}
            {modeText}
        </>
    );
    if (!canSetRule) return <span className={styles.meta}>{lock}</span>;
    return (
        <button
            type="button"
            className={classNames(styles.meta, styles.modeButton)}
            aria-pressed={enforced}
            aria-label={`${label}: ${modeText} – ${modeAction}`}
            title={modeAction}
            disabled={pending}
            onClick={() => onToggle(enforced ? 'SUGGESTED' : 'ENFORCED')}
        >
            {lock}
        </button>
    );
};

/**
 * One setting with two independent decisions: the round button switches it on or off, the lock
 * decides whether it is a requirement for the levels below or stays adjustable there.
 */
export const PermissionPolicyControl = ({
    featureKey,
    label,
    policy,
    level,
    onChange,
    pending = false,
    disabled = false,
    supportingText,
    compact = false,
    withoutRule = false,
}: PermissionPolicyControlProps) => {
    const { t } = useTranslation();
    const enforced = policy.mode === 'ENFORCED';
    const inheritedRule = level !== 'platform' && enforced && policy.inherited === true;
    // A Beratungsstelle has no level below it, so it never sets a requirement.
    const canSetRule = level !== 'agency' && !inheritedRule && !disabled;
    const canSwitch = !inheritedRule && !disabled && !pending;

    const valueText = t(
        policy.value ? 'tenants.permissions.policy.activated' : 'tenants.permissions.policy.deactivated',
    );
    const valueAction = t(
        policy.value ? 'tenants.permissions.policy.deactivate' : 'tenants.permissions.policy.activate',
    );

    return (
        <div
            className={classNames(styles.control, { [styles.compact]: compact })}
            data-feature-policy={featureKey}
            data-tour-target="permission-policy"
        >
            <div className={styles.copy}>
                <span className={styles.label}>{label}</span>
                {!withoutRule && (
                    <PolicyModeLock
                        label={label}
                        mode={policy.mode}
                        canSetRule={canSetRule}
                        pending={pending}
                        onToggle={(mode) => onChange({ value: policy.value, mode })}
                    />
                )}
                {supportingText && <span className={styles.supportingText}>{supportingText}</span>}
            </div>
            <button
                type="button"
                className={classNames(styles.switchButton, policy.value ? styles.active : styles.inactive)}
                aria-pressed={policy.value}
                aria-label={canSwitch ? `${label}: ${valueText} – ${valueAction}` : `${label}: ${valueText}`}
                title={canSwitch ? valueAction : undefined}
                disabled={!canSwitch}
                onClick={() => onChange({ value: !policy.value, mode: level === 'agency' ? 'SUGGESTED' : policy.mode })}
            >
                {policy.value ? <CheckIcon /> : <BlockIcon />}
            </button>
        </div>
    );
};
