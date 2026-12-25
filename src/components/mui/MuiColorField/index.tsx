import { ConfigProvider, Form } from 'antd';
import type { Rule } from 'antd/lib/form';
import FormHelperText from '@mui/material/FormHelperText';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import ColorSelector from '../../ColorSelector/ColorSelector';
import styles from './styles.module.scss';
import { requiredLabel, withRequiredRule } from '../../../utils/formRules';

type FieldName = string | Array<string | number>;

interface MuiColorControlProps {
    /** Injected by antd `Form.Item`. */
    value?: string;
    onChange?: (value: string) => void;
    fieldName: FieldName;
    label: string;
    helpText?: string;
    disabled?: boolean;
    showContrast?: boolean;
    description?: string;
    /** Injected by antd `Form.Item`. */
    id?: string;
}

const MuiColorControl = ({
    value,
    onChange,
    fieldName,
    label,
    helpText,
    disabled,
    showContrast,
    description,
    id,
}: MuiColorControlProps) => {
    const { componentDisabled } = ConfigProvider.useConfig();
    const isDisabled = componentDisabled || disabled;
    const { status } = Form.Item.useStatus();
    const form = Form.useFormInstance();
    const isError = status === 'error';
    const errors = form?.getFieldError(fieldName as any) ?? [];
    const helperText = (isError && errors[0]) || helpText || undefined;

    // A native group, without the browser's fieldset frame.
    return (
        <fieldset id={id} aria-label={label} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
            <ColorSelector
                isLoading={isDisabled}
                label={label}
                tenantColor={value}
                setColorValue={(_field, color: string) => onChange?.(color)}
                field="primaryColor"
                showContrast={showContrast}
                description={description}
            />
            {helperText ? <FormHelperText error={isError}>{helperText}</FormHelperText> : null}
        </fieldset>
    );
};

export interface MuiColorFieldProps {
    name?: FieldName;
    /** i18n key for the visible label. */
    labelKey?: string;
    /** i18n key for static helper text below the field. */
    help?: string;
    required?: boolean;
    disabled?: boolean;
    rules?: Rule[];
    className?: string;
    /** Show the WCAG contrast badge next to the hex code (theme colours, #1374). */
    showContrast?: boolean;
    /** i18n key for one line under the label saying what the colour is used for (#1374). */
    descriptionKey?: string;
}

/**
 * antd `Form.Item` (noStyle) wrapping the `react-colorful` hex picker, with the
 * MUI helper-text/error treatment the rest of the `mui/` fields use.
 *
 * Drop-in replacement for the antd-based `FormColorSelectorField` — this closes
 * the "email theme colour picker" item deferred in #340. The picker itself
 * stays `react-colorful`: MUI ships no colour picker, and swapping the widget
 * would change the visual, not just the framework.
 */
export const MuiColorField = ({
    name,
    labelKey,
    help,
    required,
    disabled,
    rules = [],
    className,
    showContrast,
    descriptionKey,
}: MuiColorFieldProps) => {
    const { t } = useTranslation();

    return (
        <div className={classNames(styles.root, className)}>
            <Form.Item name={name as any} rules={withRequiredRule(rules, required, t('form.errors.required'))} noStyle>
                <MuiColorControl
                    fieldName={name}
                    label={requiredLabel(t(labelKey), required)}
                    helpText={help ? t(help) : undefined}
                    disabled={disabled}
                    showContrast={showContrast}
                    description={descriptionKey ? t(descriptionKey) : undefined}
                />
            </Form.Item>
        </div>
    );
};

export default MuiColorField;
