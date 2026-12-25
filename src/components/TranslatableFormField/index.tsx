import { Form } from 'antd';
import { cloneElement, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import { MuiSelectField } from '../mui/MuiSelectField';
import { useTenantAdminData } from '../../hooks/useTenantAdminData.hook';
import { REVEAL_FIELD_EVENT } from '../../utils/formErrorNavigation';
import styles from './styles.module.scss';

export interface TranslatableFormFieldProps {
    name: string | string[];
    children: React.ReactElement<any>;
}

// Per-language editing is OPTIONAL: the language switcher only lets you edit
// each active language if you want to. There is intentionally no "fill all
// languages" requirement (that was a wrong constraint). Machine translation
// (opt-in, via API, clearly labelled) is planned as a later helper.
export const TranslatableFormField = ({ name, children }: TranslatableFormFieldProps) => {
    const { t } = useTranslation();
    const { data: tenantData } = useTenantAdminData();
    const namePath = name instanceof Array ? name : [name];
    const fieldData = Form.useWatch([...namePath]);
    const languages = useMemo(
        () => tenantData?.settings?.activeLanguages || ['de'],
        [tenantData?.settings?.activeLanguages],
    );

    const form = Form.useFormInstance();
    const fields = useRef<HTMLDivElement>(null);
    const path = JSON.stringify(namePath);
    // A refused submit may point at a language that is switched away: switch to it.
    useEffect(() => {
        const element = fields.current;
        const reveal = (event: Event) => {
            if (!(event.target instanceof Element)) return;
            const language = event.target.getAttribute('data-language');
            if (language) form.setFieldValue([...JSON.parse(path), 'translate'], language);
        };
        element?.addEventListener(REVEAL_FIELD_EVENT, reveal);
        return () => element?.removeEventListener(REVEAL_FIELD_EVENT, reveal);
    }, [form, path]);

    return (
        <div ref={fields} className={styles.languageFields}>
            {languages.length > 1 && (
                <MuiSelectField
                    initialValue="de"
                    label="languages"
                    name={[...namePath, 'translate']}
                    className={styles.translateField}
                >
                    {languages.map((language) => (
                        <MuiSelectField.Option value={language} key={language}>
                            {t(`language.${language}`)}
                        </MuiSelectField.Option>
                    ))}
                </MuiSelectField>
            )}

            {languages.map((language) => {
                const field = cloneElement(children, {
                    name: [...namePath, language],
                    className: classNames({
                        [styles.activeLanguage]: fieldData?.translate === language || languages.length === 1,
                        [styles.notActive]: fieldData?.translate !== language && languages.length !== 1,
                    }),
                });
                return (
                    <div
                        key={language}
                        className={styles.languageFields}
                        data-language={language}
                        data-field-language={languages.length > 1 ? t(`language.${language}`) : undefined}
                    >
                        {field}
                    </div>
                );
            })}
        </div>
    );
};
