import { useTranslation } from 'react-i18next';
import { M3RichTextEditor } from '../../FormPluginEditor/M3RichTextEditor';

export const LegalTemplateComparisonPractice = () => {
    const { t, i18n } = useTranslation();
    const language = i18n.resolvedLanguage?.split('@')[0];
    const sample = t('productTour.preview.legal-template-compare.sample');
    const template = t('productTour.preview.legal-template-compare.reference');
    const heading = `<p><strong>${sample}</strong></p>`;

    return (
        <M3RichTextEditor
            title={t('productTour.preview.legal-template-compare.draft')}
            value={`${heading}<p>kontakt@beratung.example</p>`}
            contentLanguage={language}
            readOnly
            fluid
            plainText
            enableAnchors={false}
            comparison={{
                title: template,
                html: `${heading}<p>kontakt@traeger.example</p>`,
                language,
            }}
        />
    );
};
