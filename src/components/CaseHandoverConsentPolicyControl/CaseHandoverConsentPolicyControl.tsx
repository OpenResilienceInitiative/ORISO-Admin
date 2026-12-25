import type { ReactNode } from 'react';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { useTranslation } from 'react-i18next';
import { ReactComponent as SilentIcon } from '../../resources/img/svg/oriso/silent_400_24px.svg';
import { ReactComponent as SwitchOffIcon } from '../../resources/img/svg/oriso/switch_off_400_24px.svg';
import { ReactComponent as SwitchOnIcon } from '../../resources/img/svg/oriso/switch_on_400_24px.svg';
import type { CaseHandoverConsentPolicy, CaseHandoverConsentValue } from '../../types/permissionPolicy';
import { M3FabMenu, type M3FabMenuItem } from '../M3FabMenu';
import styles from '../PermissionPolicyControl/styles.module.scss';

type CaseHandoverConsentPolicyControlProps = {
    label: string;
    policy: CaseHandoverConsentPolicy;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onChange: (policy: CaseHandoverConsentPolicy) => void;
    level?: 'platform' | 'tenant' | 'agency';
    pending?: boolean;
    disabled?: boolean;
    rule?: ReactNode;
    allowSilent?: boolean;
};

const triggerIcon = (value: CaseHandoverConsentValue) => {
    if (value === 'OPT_IN') return <SwitchOnIcon aria-hidden data-icon="switch-on" />;
    if (value === 'OPT_OUT') return <SwitchOffIcon aria-hidden data-icon="switch-off" />;
    if (value === 'NONE') return <InfoOutlinedIcon aria-hidden data-icon="inform" />;
    return <SilentIcon aria-hidden data-icon="silent" />;
};

export const CaseHandoverConsentPolicyControl = ({
    label,
    policy,
    open,
    onOpenChange,
    onChange,
    level = 'tenant',
    pending = false,
    disabled = false,
    rule,
    allowSilent = true,
}: CaseHandoverConsentPolicyControlProps) => {
    const { t } = useTranslation();
    const readOnly = level !== 'platform' && policy.mode === 'ENFORCED' && policy.inherited === true;
    const valueLabel = (value: CaseHandoverConsentValue) => t(`tenants.permissions.consent.value.${value}`);
    const outcomes: CaseHandoverConsentValue[] = ['OPT_IN', 'OPT_OUT'];
    // Neither an immediate grant without objection nor silence can be imposed on a provider.
    if (policy.mode !== 'ENFORCED') {
        outcomes.push('NONE');
        if (allowSilent) outcomes.push('SILENT');
    }
    const items: M3FabMenuItem[] = outcomes.map((value) => ({
        key: value,
        label: valueLabel(value),
        description: t(`tenants.permissions.consent.effect.${value}`),
        icon: triggerIcon(value),
    }));
    const select = (key: string) => {
        const value = outcomes.find((item) => item === key);
        if (!value || readOnly || disabled || pending) return;
        onOpenChange(false);
        onChange({ value, mode: policy.mode });
    };

    return (
        <div className={styles.control} data-feature-policy="caseHandoverClientConsent">
            <div className={styles.copy}>
                <span className={styles.label}>{label}</span>
                <span className={styles.meta}>{valueLabel(policy.value)}</span>
                {rule}
            </div>

            {readOnly ? (
                <button
                    type="button"
                    className={`${styles.readOnlyButton} ${policy.value === 'NONE' ? styles.inactive : styles.active}`}
                    aria-label={`${label}: ${valueLabel(policy.value)}`}
                    disabled
                >
                    {triggerIcon(policy.value)}
                </button>
            ) : (
                <M3FabMenu
                    variant="action"
                    tone="neutral"
                    triggerIcon={triggerIcon(policy.value)}
                    items={items}
                    activeKey={policy.value}
                    open={open}
                    disabled={pending || disabled}
                    onOpenChange={onOpenChange}
                    onSelect={select}
                    openLabel={`${label}: ${t('tenants.permissions.consent.open')} – ${valueLabel(policy.value)}`}
                    closeLabel={t('tenants.permissions.policy.closeMenu')}
                />
            )}
        </div>
    );
};
