import { useEffect } from 'react';
import { Modal } from '../../Modal';
import type { TourPreviewId } from '../types';
import { TourPreviewBody } from './TourPreviewBody';
import { tourPreviewKeys } from './tourPreviews';

export interface TourPreviewDialogProps {
    id: TourPreviewId;
    open: boolean;
    onClose: () => void;
}

const foregroundModal = () => {
    let foreground: HTMLElement | undefined;
    let highestLayer = -Infinity;
    document.querySelectorAll<HTMLElement>('.ant-modal-wrap').forEach((wrapper) => {
        const { display, zIndex } = window.getComputedStyle(wrapper);
        const layer = Number(zIndex) || 0;
        if (display !== 'none' && layer >= highestLayer && wrapper.querySelector('[aria-modal="true"]')) {
            highestLayer = layer;
            foreground = wrapper;
        }
    });
    return foreground;
};

/**
 * The example a tour step offers ("Beispiel ansehen"). Above the tour overlay
 * (antd modal layer), mock data only, one close action; the tour waits behind
 * it on the same step.
 */
export const TourPreviewDialog = ({ id, open, onClose }: TourPreviewDialogProps) => {
    const { titleKey, descriptionKey } = tourPreviewKeys(id);

    useEffect(() => {
        if (!open) return undefined;
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            const foreground = foregroundModal();
            if (foreground?.dataset.testid !== 'tour-preview-dialog') {
                // Let a nested modal handle its own Escape. During its focus
                // transition, keep a key aimed at the background from Joyride.
                if (foreground && event.target instanceof Node && !foreground.contains(event.target)) {
                    event.stopPropagation();
                }
                return;
            }
            // Joyride listens on body. The preview owns Escape while it is on top.
            event.preventDefault();
            event.stopPropagation();
            onClose();
        };
        document.addEventListener('keydown', closeOnEscape, true);
        return () => document.removeEventListener('keydown', closeOnEscape, true);
    }, [onClose, open]);

    return (
        <Modal
            open={open}
            titleKey={titleKey}
            descriptionKey={descriptionKey}
            okLabelKey="productTour.preview.close"
            onConfirm={onClose}
            onClose={onClose}
            width={id === 'legal-template-compare' ? 900 : 640}
            scrollableBody
            keyboard={false}
            wrapperTestId="tour-preview-dialog"
        >
            {open && <TourPreviewBody key={id} id={id} onSkip={onClose} />}
        </Modal>
    );
};
