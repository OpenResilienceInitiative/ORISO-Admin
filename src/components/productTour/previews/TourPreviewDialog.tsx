import { Modal } from '../../Modal';
import type { TourPreviewId } from '../types';
import { TourPreviewBody } from './TourPreviewBody';
import { tourPreviewKeys } from './tourPreviews';

export interface TourPreviewDialogProps {
    id: TourPreviewId;
    open: boolean;
    onClose: () => void;
}

/**
 * The example a tour step offers ("Beispiel ansehen"). Above the tour overlay
 * (antd modal layer), mock data only, one close action; the tour waits behind
 * it on the same step.
 */
export const TourPreviewDialog = ({ id, open, onClose }: TourPreviewDialogProps) => {
    const { titleKey, descriptionKey } = tourPreviewKeys(id);
    return (
        <Modal
            open={open}
            titleKey={titleKey}
            descriptionKey={descriptionKey}
            okLabelKey="productTour.preview.close"
            onConfirm={onClose}
            onClose={onClose}
            width={640}
            scrollableBody
            wrapperTestId="tour-preview-dialog"
        >
            <TourPreviewBody id={id} />
        </Modal>
    );
};
