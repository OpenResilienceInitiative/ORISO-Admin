import { InfoOutlined } from '@mui/icons-material';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import editorStyles from '../../../../FormPluginEditor/M3RichTextEditor.module.scss';
import { IconButton } from '../../../../IconButton';
import { M3Tooltip } from '../../../../M3Tooltip';

export const PublishedDpaHelp = ({ text, hint }: { text: string; hint: string }) => {
    const { t } = useTranslation();
    const [expanded, setExpanded] = useState(false);
    const helpId = useId();
    const helpRow = useRef<HTMLDivElement>(null);

    const closeHint = () => {
        setExpanded(false);
        helpRow.current?.querySelector('button')?.focus();
    };

    return (
        <div className={editorStyles.helpRow} ref={helpRow}>
            <M3Tooltip text={expanded ? '' : text} keepWrapper portal>
                <IconButton
                    icon={<InfoOutlined />}
                    ariaLabel={t('legal.draft.notice.show')}
                    ariaExpanded={expanded}
                    ariaControls={helpId}
                    onClick={() => setExpanded((open) => !open)}
                />
            </M3Tooltip>
            <div id={helpId} hidden={!expanded}>
                {expanded && (
                    <div className={editorStyles.helpTexts}>
                        <p className={editorStyles.helpText}>{text}</p>
                        <p className={editorStyles.helpHint}>
                            {hint}{' '}
                            <button type="button" className={editorStyles.helpHintDismiss} onClick={closeHint}>
                                {t('legal.dpa.hideHint')}
                            </button>
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};
