import { ChangeEvent, ElementType, FocusEvent, useId, useLayoutEffect, useRef, useState } from 'react';
import { ConfigProvider, Form, Input, type InputProps, type InputRef } from 'antd';
import classNames from 'classnames';
import styles from './floatingLabelInput.module.scss';

export interface FloatingLabelInputProps extends Omit<InputProps, 'variant' | 'size'> {
    /** Visible label. Rests in the field like a placeholder, floats into the outline gap on focus/fill. */
    label: string;
    /**
     * Renders the field in the M3 error state (error-coloured outline + label).
     * When omitted, the state is derived from a surrounding antd `Form.Item`
     * via `Form.Item.useStatus()`; pass a boolean to override.
     */
    error?: boolean;
    /** Supporting text below the field; shown in the error colour while the field is in the error state. */
    supportingText?: string;
    ref?: React.Ref<InputRef>;
    /**
     * Underlying antd control rendered inside the outlined shell.
     * Supports `Input` (default), `Input.Password` and `Input.TextArea`.
     */
    component?: ElementType;
}

/**
 * M3 outlined text field with an animated floating label (Figma 1165:17005,
 * "Search Bar Admin Panel"): in the resting state only the label is visible in
 * placeholder position; on focus or when filled it floats up into the outline
 * gap. A native `placeholder` (if provided) only appears once the field is
 * focused — MUI behaviour. Colours come from the `--m3-*` admin theme tokens.
 * The surface behind the floated label defaults to the M3 background and can
 * be aligned with the parent surface via the `--admin-field-label-surface`
 * (legacy: `--global-search-field-surface`) custom property.
 */
const FloatingLabelInputControl = ({
    label,
    error,
    supportingText,
    className,
    id,
    value,
    defaultValue,
    disabled,
    placeholder,
    ref,
    component,
    onBlur,
    onChange,
    onFocus,
    ...inputProps
}: FloatingLabelInputProps) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const supportingTextId = `${inputId}-supporting-text`;
    const [focused, setFocused] = useState(false);
    const [longLabel, setLongLabel] = useState(false);
    const measurementRef = useRef<HTMLSpanElement>(null);

    useLayoutEffect(() => {
        const measurement = measurementRef.current;
        if (!measurement) return undefined;
        const update = () => setLongLabel(measurement.scrollWidth > measurement.clientWidth + 1);
        update();
        if (typeof ResizeObserver === 'undefined') {
            window.addEventListener('resize', update);
            return () => window.removeEventListener('resize', update);
        }
        const observer = new ResizeObserver(update);
        observer.observe(measurement);
        return () => observer.disconnect();
    }, [label]);
    const [internalValue, setInternalValue] = useState(defaultValue ?? '');
    // Inside a Form.Item this reflects the validation state; standalone it stays undefined.
    const { status } = Form.Item.useStatus();
    const { componentDisabled } = ConfigProvider.useConfig();
    const isControlled = value !== undefined;
    const currentValue = isControlled ? value : internalValue;
    const hasValue = String(currentValue ?? '').length > 0;
    const floating = focused || hasValue;
    const hasError = error ?? status === 'error';
    const isDisabled = disabled ?? componentDisabled ?? false;
    // `any` on purpose: the union of Input/Password/TextArea prop types would
    // reject the shared borderless/value/handler wiring below.
    const Component = (component ?? Input) as any;
    const isTextArea = component === Input.TextArea;
    const isPassword = component === Input.Password;

    const handleFocus = (event: FocusEvent<HTMLInputElement>) => {
        setFocused(true);
        onFocus?.(event);
    };

    const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
        setFocused(false);
        onBlur?.(event);
    };

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
        if (!isControlled) {
            setInternalValue(event.target.value);
        }

        onChange?.(event);
    };

    return (
        <div
            className={classNames(
                styles.field,
                {
                    [styles.fieldFocused]: focused,
                    [styles.fieldError]: hasError,
                    [styles.fieldDisabled]: isDisabled,
                    [styles.fieldMultiline]: isTextArea,
                    [styles.fieldPassword]: isPassword,
                    [styles.labelFloating]: floating,
                    [styles.fieldLongLabel]: longLabel,
                },
                className,
            )}
        >
            <label className={styles.label} htmlFor={inputId}>
                {label}
            </label>
            <div className={styles.outline} data-field-outline>
                <span ref={measurementRef} className={styles.measurement} aria-hidden="true">
                    {label}
                </span>
                <Component
                    {...(isTextArea ? { autoSize: { minRows: 3 } } : null)}
                    {...inputProps}
                    title={inputProps.title ?? label}
                    id={inputId}
                    ref={ref}
                    className={styles.input}
                    variant="borderless"
                    placeholder={focused ? placeholder : undefined}
                    value={currentValue}
                    disabled={isDisabled}
                    aria-invalid={hasError || undefined}
                    aria-describedby={
                        // Keeps antd's pointer to the error text below the field.
                        [inputProps['aria-describedby'], supportingText && supportingTextId]
                            .filter(Boolean)
                            .join(' ') || undefined
                    }
                    onBlur={handleBlur}
                    onChange={handleChange}
                    onFocus={handleFocus}
                />
            </div>
            {supportingText && (
                <span className={styles.supportingText} id={supportingTextId}>
                    {supportingText}
                </span>
            )}
        </div>
    );
};

// A public noStyle adapter supplies a valid status context standalone and
// inherits the enclosing Form.Item validation status without adding a DOM box.
// Keep value/onChange/id/ref on the actual control so named outer items bind it.
export const FloatingLabelInput = (props: FloatingLabelInputProps) => (
    <Form.Item noStyle>
        <FloatingLabelInputControl {...props} />
    </Form.Item>
);

export default FloatingLabelInput;
