import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import {
    MuiFormField,
    MuiFormList,
    useMuiFieldValue,
    useMuiFormDisabled,
} from '../../../../../../components/mui/MuiFormField';
import { MuiRadioGroupField } from '../../../../../../components/mui/MuiRadioGroupField';
import { M3Button } from '../../../../../../components/M3Button';
import { IconButton } from '../../../../../../components/IconButton';
import { isFiveDigitPostcode, isOrderedRange } from './postCodeRules';
import styles from './styles.module.scss';

interface PostCodeRange {
    from: string;
    until: string;
}

const LIST_NAME = 'postCodes';

/**
 * The postcode ranges ("Von" – "Bis") a counselling centre is found for in the registration.
 * Rows are stored as `postCodes: [{ from, until }]`; the API contract is unchanged.
 */
export const PostCodeRanges = () => {
    const { t } = useTranslation();
    const readOnly = useMuiFormDisabled();
    const labelId = useId();
    const fiveDigits = {
        validator: (_rule: unknown, value: unknown) =>
            isFiveDigitPostcode(value) ? Promise.resolve() : Promise.reject(new Error(t('agency.postcode.minimum'))),
    };

    return (
        <div className={styles.ranges} role="group" aria-labelledby={labelId}>
            <p id={labelId} className={styles.label}>
                {t('agency.form.registrationSettings.newPostCodeLabel')}
            </p>
            <MuiFormList<PostCodeRange>
                name={LIST_NAME}
                rules={[
                    {
                        validator: (_rule: unknown, value: unknown[] | undefined) =>
                            value?.length
                                ? Promise.resolve()
                                : Promise.reject(new Error(t('agency.postcode.rangeRequired'))),
                    },
                ]}
            >
                {(rows, { add, remove }) => (
                    <>
                        {rows.map((row) => (
                            <div key={row.key} className={styles.row} data-testid="postcode-range-row">
                                <MuiFormField
                                    label={t('agency.form.registrationSettings.fromPostCode')}
                                    className={styles.field}
                                    name={[row.name, 'from']}
                                    required
                                    inputProps={{ maxLength: 5, inputMode: 'numeric', autoComplete: 'off' }}
                                    rules={[fiveDigits]}
                                />
                                <span className={styles.dash} aria-hidden>
                                    –
                                </span>
                                <MuiFormField
                                    label={t('agency.form.registrationSettings.toPostCode')}
                                    className={styles.field}
                                    name={[row.name, 'until']}
                                    required
                                    inputProps={{ maxLength: 5, inputMode: 'numeric', autoComplete: 'off' }}
                                    dependencies={[[LIST_NAME, row.name, 'from']]}
                                    rules={[
                                        fiveDigits,
                                        ({ getFieldValue }) => ({
                                            validator: (_rule: unknown, until: unknown) =>
                                                isOrderedRange(getFieldValue([LIST_NAME, row.name, 'from']), until)
                                                    ? Promise.resolve()
                                                    : Promise.reject(new Error(t('agency.postcode.rangeOrder'))),
                                        }),
                                    ]}
                                />
                                {!readOnly && (
                                    <IconButton
                                        variant="filled"
                                        className={styles.remove}
                                        icon={<CloseIcon />}
                                        ariaLabel={t('agency.form.registrationSettings.removePostCode')}
                                        onClick={() => remove(row.name)}
                                    />
                                )}
                            </div>
                        ))}
                        {!readOnly && (
                            <M3Button
                                variant="outlined"
                                className={styles.add}
                                icon={<AddIcon fontSize="inherit" />}
                                onClick={() => add({ from: '', until: '' })}
                            >
                                {t('agency.form.registrationSettings.addNewPostCode')}
                            </M3Button>
                        )}
                    </>
                )}
            </MuiFormList>
        </div>
    );
};

/**
 * "Für welches Gebiet ist die Beratungsstelle sichtbar in der Registrierung?": all postcodes,
 * or the ranges below. Stores `postCodeRangesActive`; the ranges only exist while it is `true`.
 */
export const PostCodeArea = () => {
    const { t } = useTranslation();
    const rangesActive = useMuiFieldValue<boolean>('postCodeRangesActive');

    return (
        <div className={styles.area} data-tour-target="agency-postcodes">
            <MuiRadioGroupField
                vertical
                labelKey="agency.form.registrationSettings.postCodeTitle"
                name="postCodeRangesActive"
            >
                <MuiRadioGroupField.Radio value={false}>
                    {t('agency.form.registrationSettings.allPostCode')}
                </MuiRadioGroupField.Radio>
                <MuiRadioGroupField.Radio value>
                    {t('agency.form.registrationSettings.onlySelectedPostCodes')}
                </MuiRadioGroupField.Radio>
            </MuiRadioGroupField>
            {rangesActive && <PostCodeRanges />}
        </div>
    );
};
