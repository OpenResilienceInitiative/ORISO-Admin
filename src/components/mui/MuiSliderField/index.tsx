import * as React from 'react';
import { ConfigProvider, Form } from 'antd';
import FormControl from '@mui/material/FormControl';
import FormLabel from '@mui/material/FormLabel';
import FormHelperText from '@mui/material/FormHelperText';
import Slider from '@mui/material/Slider';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import styles from './styles.module.scss';

type FieldName = string | Array<string | number>;
type RangeValue = [number, number];
type SliderValue = RangeValue | number;

/** A labelled point on the track; the label is shown as given (translate it before). */
export interface SliderMark {
    value: number;
    label: string;
}

interface MuiSliderControlProps {
    /** Injected by antd `Form.Item`. */
    value?: SliderValue | null;
    onChange?: (value: SliderValue) => void;
    fieldName: FieldName;
    label?: string;
    helpText?: string;
    min: number;
    max: number;
    disabled?: boolean;
    range: boolean;
    step?: number;
    marks?: SliderMark[];
    valueLabelFormat?: (value: number) => string;
    emptyValue?: number;
}

/**
 * The field can be empty before the agency is loaded; a range then falls back to the full range. A
 * single value that is not set yet shows at `emptyValue` (else the minimum) until it is moved.
 */
const currentSliderValue = (
    value: SliderValue | null | undefined,
    { range, min, max, emptyValue }: { range: boolean; min: number; max: number; emptyValue?: number },
): SliderValue => {
    if (range) {
        return Array.isArray(value) && value.length === 2 ? value : [min, max];
    }
    return value == null || Array.isArray(value) ? emptyValue ?? min : value;
};

/**
 * Inner MUI range slider. Validation status comes from the surrounding
 * `Form.Item`, the message from the form instance — as in `MuiFormField`.
 */
const MuiSliderControl = ({
    value,
    onChange,
    fieldName,
    label,
    helpText,
    min,
    max,
    disabled,
    range,
    step,
    marks,
    valueLabelFormat,
    emptyValue,
}: MuiSliderControlProps) => {
    const labelId = React.useId();
    const { componentDisabled } = ConfigProvider.useConfig();
    const isDisabled = componentDisabled || disabled;
    const { status } = Form.Item.useStatus();
    const form = Form.useFormInstance();
    const isError = status === 'error';
    const errors = form?.getFieldError(fieldName as any) ?? [];
    const helperText = (isError && errors[0]) || helpText || undefined;

    const current = currentSliderValue(value, { range, min, max, emptyValue });

    const handleChange = (_event: Event, next: number | number[]) => {
        onChange?.(next as SliderValue);
    };

    return (
        <FormControl className={styles.control} disabled={isDisabled} error={isError} fullWidth>
            {label && (
                <FormLabel
                    id={labelId}
                    className={styles.label}
                    // MUI's own label ink is fixed black: take the scheme's variant ink in light and dark.
                    sx={{ color: 'var(--m3-on-surface-variant, #444748)' }}
                >
                    {label}
                </FormLabel>
            )}
            <Slider
                className={styles.slider}
                value={current}
                onChange={handleChange}
                min={min}
                max={max}
                step={step}
                disabled={isDisabled}
                disableSwap={range}
                // A single value is a point on a centred scale, not an amount from the left end.
                track={range ? 'normal' : false}
                // antd rendered both handle tooltips permanently open; `on` is the
                // MUI equivalent, and the marks reproduce the min/max end labels.
                valueLabelDisplay="on"
                valueLabelFormat={valueLabelFormat}
                getAriaValueText={valueLabelFormat ? (thumbValue) => valueLabelFormat(thumbValue) : undefined}
                marks={
                    marks ?? [
                        { value: min, label: String(min) },
                        { value: max, label: String(max) },
                    ]
                }
                // A range names its thumbs "<label> min/max"; a single thumb is named by the label.
                getAriaLabel={range ? (index) => (index === 0 ? `${label} min` : `${label} max`) : undefined}
                aria-labelledby={!range && label ? labelId : undefined}
                sx={{
                    color: 'var(--admin-control-selected, var(--m3-primary, #a5000a))',
                    '& .MuiSlider-rail': {
                        backgroundColor: 'var(--input-border-color, var(--m3-outline, #747878))',
                    },
                    '& .MuiSlider-valueLabel': {
                        backgroundColor: 'var(--admin-control-selected, var(--m3-primary, #a5000a))',
                        // The ink of the selected-control fill, so the value reads on the light dark-mode fill.
                        color: 'var(--admin-on-control-active, var(--m3-on-primary, #ffffff))',
                        fontFamily: 'var(--m3-body-font-family)',
                    },
                    // The labels name the points; a dot under each would read as a stray stop.
                    '& .MuiSlider-mark': { display: range ? undefined : 'none' },
                    '& .MuiSlider-markLabel': {
                        color: 'var(--admin-form-muted-text)',
                        fontFamily: 'var(--m3-body-font-family)',
                    },
                }}
            />
            {helperText ? (
                <FormHelperText
                    // MUI greys a disabled field's helper below 4.5 : 1; it still explains the locked value.
                    sx={
                        isError
                            ? undefined
                            : { '&, &.Mui-disabled': { color: 'var(--m3-on-surface-variant, #444748)' } }
                    }
                >
                    {helperText}
                </FormHelperText>
            ) : null}
        </FormControl>
    );
};

export interface MuiSliderFieldProps {
    name: FieldName;
    /** i18n key for the visible label. */
    label: string;
    /** i18n key for static helper text below the slider. */
    help?: string;
    min: number;
    max: number;
    disabled?: boolean;
    className?: string;
    /** Two thumbs and a `[min, max]` value (default); `false` for one thumb and a number value. */
    range?: boolean;
    step?: number;
    /** Labelled points instead of the min/max end labels; labels are i18n keys. */
    marks?: SliderMark[];
    /** Text of the value label and of the thumb's `aria-valuetext`. */
    valueLabelFormat?: (value: number) => string;
    /** Single value only: where the thumb sits while the field is empty (default `min`). */
    emptyValue?: number;
}

/**
 * antd `Form.Item` (noStyle) wrapping a Material UI `Slider`: a range by default, or one value
 * with `range={false}`. Drop-in replacement for the antd-based `SliderFormField`.
 */
export const MuiSliderField = ({
    name,
    label,
    help,
    min,
    max,
    disabled,
    className,
    range = true,
    step,
    marks,
    valueLabelFormat,
    emptyValue,
}: MuiSliderFieldProps) => {
    const { t } = useTranslation();

    return (
        <div className={classNames(styles.root, className)}>
            <Form.Item name={name as any} noStyle>
                <MuiSliderControl
                    fieldName={name}
                    label={t(label)}
                    helpText={help ? t(help) : undefined}
                    min={min}
                    max={max}
                    disabled={disabled}
                    range={range}
                    step={step}
                    marks={marks?.map((mark) => ({ value: mark.value, label: t(mark.label) }))}
                    valueLabelFormat={valueLabelFormat}
                    emptyValue={emptyValue}
                />
            </Form.Item>
        </div>
    );
};

export default MuiSliderField;
