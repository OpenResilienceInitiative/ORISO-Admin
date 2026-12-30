import { useTranslation } from 'react-i18next';
import { OnboardingPasswordField } from './OnboardingPasswordField';

export interface LocalizedPasswordInputProps {
    label: string;
    /** Optional so an antd `Form.Item` can inject `value` / `onChange`. */
    value?: string;
    onChange?: (value: string) => void;
    className?: string;
    autoFocus?: boolean;
    /** Injected by an antd `Form.Item`. */
    id?: string;
    'aria-required'?: boolean | 'true' | 'false';
    'aria-invalid'?: boolean | 'true' | 'false';
    'aria-describedby'?: string;
}

/** The registration-style password field with its show / hide text from i18n. */
export const LocalizedPasswordInput = ({
    label,
    value = '',
    onChange,
    className,
    autoFocus,
    ...field
}: LocalizedPasswordInputProps) => {
    const { t } = useTranslation();
    return (
        <OnboardingPasswordField
            {...field}
            label={label}
            value={value}
            onChange={(next) => onChange?.(next)}
            showLabel={t('onboarding.password.show')}
            hideLabel={t('onboarding.password.hide')}
            className={className}
            autoFocus={autoFocus}
        />
    );
};
