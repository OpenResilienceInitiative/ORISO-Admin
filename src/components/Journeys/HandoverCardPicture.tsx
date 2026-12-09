import { useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { M3Button } from '../M3Button';
import { M3Select } from '../M3Select';
import { journeyImageURL } from '../../appConfig';
import { JourneyImageRejectedError, uploadJourneyImage } from '../../api/journeys/journeys';
import { HANDOVER_ARTWORKS, type HandoverCard } from './journey';
import { isJourneyImageType, JOURNEY_IMAGE_TYPES, prepareJourneyImage } from './journeyImage';
import styles from './styles.module.scss';

const NO_PICTURE = 'none';
const OWN_PICTURE = 'own';
const UPLOAD = 'upload';

type UploadError = 'type' | 'size' | 'failed';

const popupContainer = (node: HTMLElement) => node.parentElement ?? document.body;

interface HandoverCardPictureProps {
    card: HandoverCard;
    number: number;
    onChange: (picture: Pick<HandoverCard, 'artwork' | 'image'>) => void;
}

/** A motif from the Frontend's set, an uploaded picture, or none (ADR-040 decision 20). */
export const HandoverCardPicture = ({ card, number, onChange }: HandoverCardPictureProps) => {
    const { t } = useTranslation();
    const input = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<UploadError>();

    const choose = () => input.current?.click();

    const upload = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (input.current) input.current.value = '';
        if (!file) return;
        setError(undefined);
        if (!isJourneyImageType(file.type)) {
            setError('type');
            return;
        }
        setUploading(true);
        try {
            const { blob, name } = await prepareJourneyImage(file);
            const { id } = await uploadJourneyImage(blob, name);
            onChange({ artwork: undefined, image: id });
        } catch (failure) {
            const refusal = failure instanceof JourneyImageRejectedError ? failure.refusal : 'other';
            setError(refusal === 'other' ? 'failed' : refusal);
        } finally {
            setUploading(false);
        }
    };

    const select = (value: string) => {
        if (value === UPLOAD) choose();
        else if (value !== OWN_PICTURE) {
            onChange({ artwork: HANDOVER_ARTWORKS.find((artwork) => artwork === value), image: undefined });
        }
    };

    return (
        <div className={styles.handoverPicture}>
            <M3Select<string>
                aria-label={t('journeys.handover.artwork', { number })}
                value={card.image ? OWN_PICTURE : card.artwork ?? NO_PICTURE}
                disabled={uploading}
                options={[
                    { value: NO_PICTURE, label: t('journeys.handover.artwork.none') },
                    ...(card.image ? [{ value: OWN_PICTURE, label: t('journeys.handover.image.own') }] : []),
                    ...HANDOVER_ARTWORKS.map((artwork) => ({
                        value: artwork,
                        label: t(`journeys.handover.artwork.${artwork}`),
                    })),
                    { value: UPLOAD, label: t('journeys.handover.image.upload') },
                ]}
                onChange={select}
                getPopupContainer={popupContainer}
            />
            <input
                ref={input}
                type="file"
                hidden
                accept={JOURNEY_IMAGE_TYPES.join(',')}
                onChange={upload}
                data-testid={`journey-handover-card-${number}-image-file`}
            />
            {card.image && (
                <div className={styles.handoverImageRow}>
                    <img
                        className={styles.handoverImage}
                        src={journeyImageURL(card.image)}
                        alt={t('journeys.handover.image.preview', { number })}
                    />
                    <span className={styles.handoverImageActions}>
                        <M3Button variant="outlined" disabled={uploading} onClick={choose}>
                            {t('journeys.handover.image.replace')}
                        </M3Button>
                        <M3Button
                            variant="text"
                            disabled={uploading}
                            onClick={() => onChange({ artwork: undefined, image: undefined })}
                        >
                            {t('journeys.handover.image.remove')}
                        </M3Button>
                    </span>
                </div>
            )}
            {uploading && (
                <p className={styles.help}>
                    <output>{t('journeys.handover.image.uploading')}</output>
                </p>
            )}
            {error && (
                <p className={styles.handoverImageError} role="alert">
                    {t(`journeys.handover.image.error.${error}`)}
                </p>
            )}
        </div>
    );
};
