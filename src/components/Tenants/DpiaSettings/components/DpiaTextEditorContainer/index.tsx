import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Skeleton } from 'antd';
import { useTranslation } from 'react-i18next';
import { DpiaTextEditor } from '../DpiaTextEditor';
import { DpiaTextDocument, DpiaTextGateway, dpiaTextGateway } from '../../api/dpiaTextGateway';
import { DpiaTextMap } from '../../utils/dpiaSections';
import { seedDpiaDefaults, stripDpiaDefaults } from '../../utils/dpiaDefaults';
import { Notify } from '../../../../Notify';

interface DpiaTextEditorContainerProps {
    /** Persistence adapter; stories and tests pass their own. */
    gateway?: DpiaTextGateway;
    readOnly?: boolean;
}

type SaveRequest = { texts: DpiaTextMap; publish: boolean };

/**
 * Loads the platform's DSFA free texts and wires the save/publish calls. Kept separate from the
 * card so the card stays a pure, story-testable component with no data fetching in it.
 */
export const DpiaTextEditorContainer = ({ gateway = dpiaTextGateway, readOnly }: DpiaTextEditorContainerProps) => {
    const { t } = useTranslation();
    const editorAnchorId = useId();

    const [document, setDocument] = useState<DpiaTextDocument>();
    const [savedTexts, setSavedTexts] = useState<DpiaTextMap>();
    const [loadFailed, setLoadFailed] = useState(false);
    const [saveFailed, setSaveFailed] = useState(false);
    const [saving, setSaving] = useState(false);
    // The editor's map and publish flag of the last save, so retry can replay it.
    const lastSaveAttempt = useRef<SaveRequest | undefined>(undefined);
    // Discards the response of a load that a newer one has overtaken.
    const loadToken = useRef(0);
    // One save at a time, or a slow request could overwrite a newer one on the server. A burst of
    // clicks collapses into one follow-up carrying the latest content.
    const inFlight = useRef(false);
    const queued = useRef<SaveRequest | undefined>(undefined);

    const runSaves = () => {
        const request = queued.current;
        if (inFlight.current || !request) return;
        queued.current = undefined;
        inFlight.current = true;
        // Untouched default drafts must never reach the backend as "text": store them as empty,
        // so the slot stays unwritten until the operator actually edits it.
        gateway
            .save(stripDpiaDefaults(request.texts), request.publish)
            .then((next) => {
                if (queued.current) return; // already outdated
                setDocument(next);
                setSavedTexts(request.texts);
            })
            .catch(() => {
                if (!queued.current) setSaveFailed(true);
            })
            .finally(() => {
                inFlight.current = false;
                if (queued.current) runSaves();
                else setSaving(false);
            });
    };

    const load = useCallback(() => {
        setLoadFailed(false);
        loadToken.current += 1;
        const token = loadToken.current;
        gateway
            .load()
            .then((next) => {
                if (loadToken.current === token) setDocument(next);
            })
            .catch(() => {
                if (loadToken.current === token) setLoadFailed(true);
            });
    }, [gateway]);

    useEffect(load, [load]);

    const handleSave = (texts: DpiaTextMap, publish: boolean) => {
        lastSaveAttempt.current = { texts, publish };
        queued.current = { texts, publish };
        setSaving(true);
        setSaveFailed(false);
        runSaves();
    };

    const retrySave = () => {
        if (lastSaveAttempt.current) handleSave(lastSaveAttempt.current.texts, lastSaveAttempt.current.publish);
    };

    // A failed load must not look like "nothing written yet": editing on an unknown current
    // state could silently overwrite an existing DSFA text, so we withhold the editor.
    if (loadFailed) {
        return (
            <Notify
                quietText={t('notify.tile.notLoaded')}
                title={t('notify.title.dpia')}
                severity="error"
                actions={[{ label: t('tenants.legal.version.retry'), onClick: () => load() }]}
            >
                {t('dpia.editor.loadError')}
            </Notify>
        );
    }

    if (!document) {
        return <Skeleton active paragraph={{ rows: 6 }} />;
    }

    return (
        <>
            {/* A save failure is not a load failure: the editor and its unsaved chapters stay
                mounted, and only a save (not a re-fetch) is retried. */}
            {saveFailed && (
                <Notify
                    title={t('notify.title.dpia')}
                    severity="error"
                    jump={editorAnchorId}
                    onClose={() => setSaveFailed(false)}
                    actions={[{ label: t('tenants.legal.version.retry'), onClick: retrySave }]}
                >
                    {t('dpia.editor.saveError')}
                </Notify>
            )}
            <DpiaTextEditor
                anchorId={editorAnchorId}
                // Empty slots open with the pre-filled draft (see dpiaDefaults.ts); stored
                // operator text always wins.
                initialTexts={seedDpiaDefaults(document.texts)}
                statusBySection={document.statusBySection}
                savedTexts={savedTexts}
                onSave={handleSave}
                saving={saving}
                readOnly={readOnly}
            />
        </>
    );
};

export default DpiaTextEditorContainer;
