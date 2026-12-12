import Language from '@mui/icons-material/Language';
import Translate from '@mui/icons-material/Translate';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SplitDropdown } from '../../../../FormPluginEditor/SplitDropdown';
import { M3Button } from '../../../../M3Button';
import styles from './styles.module.scss';
import { isMachineTranslated } from '../../utils/translationMeta';
import { isEmptyHtml } from '../../utils/legalContentLanguages';

interface LegalContentLanguageSelectProps {
    /** The languages offered for editing/viewing. A single one leaves the control inert, never hidden. */
    languages: string[];
    /** The currently shown language. */
    value: string;
    onChange: (language: string) => void;
    /** The source ("Rechtssprache") — labelled e.g. "Deutsch (Original)". */
    sourceLanguage?: string;
    /**
     * The current content map (incl. `__meta` keys): machine-translated languages are
     * labelled e.g. "Englisch (maschinell übersetzt)" / "English (machine translated)".
     */
    contentMap?: Record<string, string>;
    /**
     * "Übersetzen": fills the shown language from the source text. It sits next to the language it
     * acts on, in the lower function bar, never between the toolbar and the text (#1724).
     */
    translate?: {
        onClick: () => void;
        loading?: boolean;
        disabled?: boolean;
        /** Anchor for the error pop-up's jump and for the product tour. */
        id?: string;
        tourTarget?: string;
        /** The error pop-up of a failed translation; renders nothing in the layout. */
        error?: ReactNode;
    };
}

/**
 * Language switcher for the multilingual legal content editors (DPA / department data
 * privacy policy) — the same optional per-language switching the LegalText cards get
 * from TranslatableFormField, but for the state-based TipTap cards. Shows the status
 * of each language: original (source) or machine-translated (from the `__meta` map).
 */
export const LegalContentLanguageSelect = ({
    languages,
    value,
    onChange,
    sourceLanguage,
    contentMap,
    translate,
}: LegalContentLanguageSelectProps) => {
    const { t } = useTranslation();

    const labelFor = (language: string): string => {
        const base = t(`language.${language}`, language);
        // "no content yet" outranks the original/translated status: a language without
        // content is exactly the gap an admin must see before publishing (#718).
        if (contentMap && isEmptyHtml(contentMap[language])) {
            return t('legal.translation.label.empty', { language: base });
        }
        if (sourceLanguage && language === sourceLanguage) {
            return t('legal.translation.label.original', { language: base });
        }
        if (isMachineTranslated(contentMap, language)) {
            return t('legal.translation.label.machineTranslated', { language: base });
        }
        return base;
    };

    const select = (
        // Compact split button in the lower function bar ("DE", Figma 1261-48667);
        // the original / machine-translated status stays in the menu below.
        <SplitDropdown
            icon={<Language />}
            label={value.toUpperCase()}
            title={`${t('languages')}: ${labelFor(value)} · ${value.toUpperCase()}`}
            tooltip={`${t('languages')}: ${labelFor(value)}`}
            // Disable, never hide: with one active language the switcher stays
            // visible and inert so the level still shows which language it holds.
            disabled={languages.length <= 1}
            menu={{
                selectable: true,
                selectedKeys: [value],
                items: languages.map((language) => ({ key: language, label: labelFor(language) })),
                onClick: ({ key }) => onChange(key),
            }}
        />
    );

    if (!translate) return select;
    return (
        <span className={styles.languageControl}>
            <span id={translate.id} data-tour-target={translate.tourTarget} className={styles.translate}>
                <M3Button
                    variant="text"
                    icon={<Translate />}
                    loading={translate.loading}
                    disabled={translate.disabled}
                    onClick={translate.onClick}
                >
                    {t('legal.translation.field.button')}
                </M3Button>
                {translate.error}
            </span>
            {select}
        </span>
    );
};

export default LegalContentLanguageSelect;
