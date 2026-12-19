import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EditorHelpText } from '../../../../FormPluginEditor/EditorHelpText';

/**
 * Help of the published AVV: the same inline help row as the imprint and the privacy statement
 * (info icon, text, bold tip). It used to be a lone info icon that unfolded the text, which left an
 * empty row with a stray icon above the deadline (#1724). "Hinweis ausblenden" hides the tip for
 * this visit only; the earlier blocker dismissal does not apply to it.
 */
export const PublishedDpaHelp = ({ text, hint }: { text: string; hint: string }) => {
    const { t } = useTranslation();
    const [hintShown, setHintShown] = useState(true);
    return (
        <EditorHelpText
            text={text}
            hint={hintShown ? hint : undefined}
            onDismissHint={() => setHintShown(false)}
            dismissHintLabel={t('legal.dpa.hideHint')}
        />
    );
};
