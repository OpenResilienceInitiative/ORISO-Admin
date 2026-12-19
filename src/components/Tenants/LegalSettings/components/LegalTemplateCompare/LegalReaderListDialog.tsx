import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DpaLegalReader } from '../../../../DpaLegalForm/DpaLegalReader';
import { M3Button } from '../../../../M3Button';
import { Modal } from '../../../../Modal';
import styles from './styles.module.scss';

export interface LegalReaderListEntry {
    id: number;
    /** The entry's date — the button's visible name. */
    label: string;
    /** Sender and state of the entry; read out with the button. */
    meta?: ReactNode;
}

interface LegalReaderListDialogProps {
    titleKey: string;
    descriptionKey: string;
    entries: LegalReaderListEntry[];
    selectedId: number;
    onSelect: (id: number) => void;
    /** Hide the list when there is only one entry to read. */
    listWhenSingle?: boolean;
    /** Sanitised HTML of the selected entry. */
    html: string;
    /** Shown between the list and the reader, for the selected entry. */
    detail?: ReactNode;
    testId: string;
    onClose: () => void;
}

/**
 * A read-only list of earlier legal texts (replaced drafts, received templates): pick one by
 * date, read it in the canonical legal reader. Nothing in here changes a draft.
 */
export const LegalReaderListDialog = ({
    titleKey,
    descriptionKey,
    entries,
    selectedId,
    onSelect,
    listWhenSingle = false,
    html,
    detail,
    testId,
    onClose,
}: LegalReaderListDialogProps) => {
    const { t } = useTranslation();
    const title = t(titleKey);
    const selected = entries.find((entry) => entry.id === selectedId);
    return (
        <Modal
            titleKey={titleKey}
            descriptionKey={descriptionKey}
            cancelLabelKey="legal.proposal.close"
            onClose={onClose}
            width={720}
        >
            {(listWhenSingle || entries.length > 1) && (
                <ul className={styles.readerList} aria-label={title}>
                    {entries.map((entry) => {
                        const metaId = `${testId}-meta-${entry.id}`;
                        const current = entry.id === selectedId;
                        return (
                            <li key={entry.id}>
                                <M3Button
                                    variant={current ? 'tonal' : 'text'}
                                    aria-pressed={current}
                                    aria-describedby={entry.meta ? metaId : undefined}
                                    onClick={() => onSelect(entry.id)}
                                >
                                    {entry.label}
                                </M3Button>
                                {entry.meta && (
                                    <span id={metaId} className={styles.readerListMeta}>
                                        {entry.meta}
                                    </span>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
            {detail}
            <DpaLegalReader html={html} label={selected ? `${title} · ${selected.label}` : title} testId={testId} />
        </Modal>
    );
};
