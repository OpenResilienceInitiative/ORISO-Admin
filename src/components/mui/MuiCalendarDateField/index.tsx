import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import dayjs, { type Dayjs } from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import utc from 'dayjs/plugin/utc';
import { Box, ButtonBase, IconButton, InputAdornment, Popover } from '@mui/material';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { MuiFormField, type MuiFormFieldProps } from '../MuiFormField';

dayjs.extend(customParseFormat);
dayjs.extend(utc);

const DATE_FORMAT = 'DD.MM.YYYY';
const calendarDate = (text: string) => dayjs.utc(text.trim(), DATE_FORMAT, true);
const iconStyle = { color: 'var(--m3-on-surface-variant)' };

export const calendarDateToIso = (text: string): string => {
    const parsed = calendarDate(text);
    return parsed.isValid() ? parsed.format('YYYY-MM-DD') : '';
};

const daysByKey = new Map([
    ['ArrowLeft', -1],
    ['ArrowRight', 1],
    ['ArrowUp', -7],
    ['ArrowDown', 7],
]);
const monthsByKey = new Map([
    ['PageUp', -1],
    ['PageDown', 1],
]);
const dayStyle = {
    width: '100%',
    aspectRatio: '1',
    borderRadius: '50%',
    color: 'var(--m3-on-surface)',
    '&:hover': { backgroundColor: 'var(--m3-surface-container-highest)' },
    '&[data-outside=true]': { color: 'var(--m3-on-surface-variant)' },
    '&[aria-current=date]': { border: '1px solid var(--m3-primary)' },
    '&[aria-pressed=true]': { backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)' },
    '&.Mui-focusVisible': { outline: '2px solid var(--admin-field-focus, var(--m3-primary))' },
};

interface MuiCalendarDateFieldProps
    extends Pick<MuiFormFieldProps, 'name' | 'label' | 'helpText' | 'disabled' | 'inputProps'> {
    value: string;
    onSelect: (date: string) => void;
    /** Today's date in the caller's time zone, when different from the browser's. */
    today?: string;
}

/** Admin version of the ORISO docked date picker, using the Admin field and theme tokens. */
export const MuiCalendarDateField = ({ value, today, onSelect, disabled, ...field }: MuiCalendarDateFieldProps) => {
    const { t, i18n } = useTranslation();
    const id = useId();
    const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
    const [focusedDate, setFocusedDate] = useState<Dayjs | null>(null);
    const activeDay = useRef<HTMLButtonElement>(null);
    const focusDayOnRender = useRef(false);
    const selected = calendarDate(value);
    const currentDay = calendarDate(today ?? dayjs().format(DATE_FORMAT));
    const month = (focusedDate ?? currentDay).startOf('month');
    const offset = (month.day() + 6) % 7;
    const start = month.subtract(offset, 'day');
    const days = Array.from({ length: Math.ceil((offset + month.daysInMonth()) / 7) * 7 }, (_, i) =>
        start.add(i, 'day'),
    );
    const locale = i18n.resolvedLanguage ?? i18n.language;
    const format = (options: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    const monthTitle = format({ month: 'long', year: 'numeric' }).format(month.toDate());
    const weekdayFormat = format({ weekday: 'short' });
    const dateLabel = format({ dateStyle: 'full' });

    useLayoutEffect(() => {
        if (focusDayOnRender.current && activeDay.current) {
            activeDay.current.focus();
            focusDayOnRender.current = false;
        }
    }, [focusedDate, anchor]);

    const onDayKey = (event: KeyboardEvent<HTMLButtonElement>, day: Dayjs) => {
        const distance = daysByKey.get(event.key);
        const monthDirection = monthsByKey.get(event.key);
        if (distance === undefined && monthDirection === undefined) return;
        event.preventDefault();
        focusDayOnRender.current = true;
        setFocusedDate(distance !== undefined ? day.add(distance, 'day') : day.add(monthDirection ?? 0, 'month'));
    };

    return (
        <>
            <MuiFormField
                {...field}
                placeholder={t('calendarDateField.placeholder')}
                disabled={disabled}
                endAdornment={
                    <InputAdornment position="end">
                        <IconButton
                            edge="end"
                            aria-label={t('calendarDateField.open')}
                            aria-haspopup="dialog"
                            aria-expanded={Boolean(anchor)}
                            aria-controls={anchor ? id : undefined}
                            disabled={disabled}
                            sx={iconStyle}
                            onClick={(event) => {
                                setFocusedDate(selected.isValid() ? selected : currentDay);
                                setAnchor(event.currentTarget);
                            }}
                        >
                            <CalendarTodayOutlined aria-hidden />
                        </IconButton>
                    </InputAdornment>
                }
            />
            <Popover
                open={Boolean(anchor)}
                anchorEl={anchor}
                container={anchor?.closest<HTMLElement>('[role="dialog"]')}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                onClose={() => setAnchor(null)}
                slotProps={{
                    transition: { onEntered: () => activeDay.current?.focus() },
                    paper: {
                        id,
                        role: 'dialog',
                        'aria-label': t('calendarDateField.open'),
                        sx: {
                            width: 328,
                            maxWidth: 'calc(100vw - 32px)',
                            p: 1.5,
                            borderRadius: 4,
                            color: 'var(--m3-on-surface)',
                            bgcolor: 'var(--m3-surface-container-high)',
                        },
                    },
                }}
            >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <IconButton
                        aria-label={t('calendarDateField.previousMonth')}
                        sx={iconStyle}
                        onClick={() => setFocusedDate(month.subtract(1, 'month'))}
                    >
                        <ChevronLeft aria-hidden />
                    </IconButton>
                    <span aria-live="polite">{monthTitle}</span>
                    <IconButton
                        aria-label={t('calendarDateField.nextMonth')}
                        sx={iconStyle}
                        onClick={() => setFocusedDate(month.add(1, 'month'))}
                    >
                        <ChevronRight aria-hidden />
                    </IconButton>
                </Box>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', textAlign: 'center' }}>
                    {days.slice(0, 7).map((day) => (
                        <Box key={day.format(DATE_FORMAT)} sx={{ py: 0.75 }} aria-hidden>
                            {weekdayFormat.format(day.toDate())}
                        </Box>
                    ))}
                    {days.map((day) => {
                        const active = day.isSame(focusedDate ?? currentDay, 'day');
                        return (
                            <ButtonBase
                                key={day.format(DATE_FORMAT)}
                                ref={active ? activeDay : undefined}
                                tabIndex={active ? 0 : -1}
                                aria-label={dateLabel.format(day.toDate())}
                                aria-current={day.isSame(currentDay, 'day') ? 'date' : undefined}
                                aria-pressed={day.isSame(selected, 'day')}
                                data-outside={!day.isSame(month, 'month')}
                                onKeyDown={(event) => onDayKey(event, day)}
                                onClick={() => {
                                    onSelect(day.format(DATE_FORMAT));
                                    setAnchor(null);
                                }}
                                sx={dayStyle}
                            >
                                {day.date()}
                            </ButtonBase>
                        );
                    })}
                </Box>
            </Popover>
        </>
    );
};
