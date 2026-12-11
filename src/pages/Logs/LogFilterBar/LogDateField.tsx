import TextField from '@mui/material/TextField';
import { useState } from 'react';
import { muiFieldSx } from '../../../components/mui/fieldSx';
import { isLogDay } from '../common/logFilters';

export interface LogDateFieldProps {
    label: string;
    /** The committed day from the URL, `YYYY-MM-DD` or ''. */
    value: string;
    onCommit: (day: string) => void;
    min?: string;
    max?: string;
    className?: string;
}

/**
 * Von or Bis. The typed text stays in the field; only a complete day (or an emptied field) reaches the URL
 * and the server. Chrome reports every partial year while typing (`0002-12-15` after the first digit), which
 * would otherwise clear the field and send a request per keystroke. Leaving the field with an incomplete day
 * restores the committed one.
 *
 * Not the shared `MuiCalendarDateField`: its text input is an antd `Form.Item` bound by `name` (via
 * `MuiFormField`), so it needs a surrounding antd Form and reports typed text only through that form.
 */
export const LogDateField = ({ label, value, onCommit, min, max, className }: LogDateFieldProps) => {
    const [text, setText] = useState(value);
    // A new committed day (a reset, a link, Back) replaces what was typed; adjusted while rendering, as React
    // recommends for state that follows a prop.
    const [committed, setCommitted] = useState(value);
    if (committed !== value) {
        setCommitted(value);
        setText(value);
    }

    return (
        <TextField
            type="date"
            className={className}
            label={label}
            value={text}
            onChange={(event) => {
                const next = event.target.value;
                setText(next);
                if (next === '' ? value !== '' : isLogDay(next) && next !== value) onCommit(next);
            }}
            onBlur={() => {
                if (text !== '' && !isLogDay(text)) setText(value);
            }}
            sx={muiFieldSx()}
            slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { min: min || undefined, max: max || undefined },
            }}
        />
    );
};
