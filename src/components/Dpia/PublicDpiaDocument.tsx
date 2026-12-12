import { DpiaDocumentPage } from './DpiaDocumentPage';
import { DPIA_CHAPTERS } from './DpiaChapters';
import { usePublicDpiaMasterData } from '../../hooks/usePublicDpiaMasterData.hook';
import styles from './styles.module.scss';

/**
 * Public composition seam. Routing/edit-save-readback acceptance belongs to #735.
 * The public view omits the editorial internal annotations; the review preview keeps them.
 */
export const PublicDpiaDocument = () => {
    const query = usePublicDpiaMasterData();
    if (query.isPending) return <output className={styles.documentState}>DPIA-Stammdaten werden geladen …</output>;
    // A failed background refetch keeps the loaded document; only a first load without data fails.
    if (query.isError && query.data === undefined)
        return (
            <p className={styles.documentState} role="alert">
                DPIA-Stammdaten sind derzeit nicht verfügbar.
            </p>
        );
    const masterData = query.data;
    return (
        <DpiaDocumentPage
            masterData={masterData}
            chapters={DPIA_CHAPTERS}
            internalNotesAvailable={false}
            initialPreset={masterData?.supervisoryAuthority?.legalFramework === 'GDPR' ? 'dsgvo' : 'kdg'}
        />
    );
};
