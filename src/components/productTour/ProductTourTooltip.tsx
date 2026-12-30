import { useContext, useEffect, useState } from 'react';
import DOMPurify from 'dompurify';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import TouchAppOutlinedIcon from '@mui/icons-material/TouchAppOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VolumeUpOutlinedIcon from '@mui/icons-material/VolumeUpOutlined';
import StopOutlinedIcon from '@mui/icons-material/StopOutlined';
import { useTranslation } from 'react-i18next';
import type { TooltipRenderProps } from 'react-joyride';
import { Button, BUTTON_TYPES } from '../button/Button';
import { M3Button } from '../M3Button';
import { IconButton } from '../IconButton';
import { TourConnectionsContext } from './TourConnectionsContext';
import { TourPreviewDialog } from './previews/TourPreviewDialog';
import { tourPreviewKeys } from './previews/tourPreviews';
import { isTargetDisabled } from './targetReadiness';
import { tourTargetSelector } from './tourEngine';
import type { TourPreviewId, TourStep } from './types';
import { useTourStepSpeech } from './useTourStepSpeech';

interface TooltipStepData {
    advanceOn?: TourStep['advanceOn'];
    hideBack?: boolean;
    preview?: TourPreviewId;
    followUp?: { labelKey: string; select: () => void };
    /** Position among the steps actually shown (skipped steps left out). */
    progress?: { position: number; total: number };
}

/**
 * Whether a click step's control is disabled right now. Checked on render and
 * again whenever the page changes the control (e.g. the licence count rises
 * while the step is open), so "Weiter" appears as soon as the click is not possible.
 */
const useTargetDisabled = (selector: string | undefined): boolean => {
    const [disabled, setDisabled] = useState(() => (selector ? isTargetDisabled(selector) : false));
    useEffect(() => {
        if (!selector) {
            setDisabled(false);
            return undefined;
        }
        const check = () => setDisabled(isTargetDisabled(selector));
        check();
        const observer = new MutationObserver(check);
        observer.observe(document.body, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['disabled', 'aria-disabled'],
        });
        return () => observer.disconnect();
    }, [selector]);
    return disabled;
};

/**
 * Admin/M3-styled Joyride tooltip. Step titles and contents arrive as i18n
 * keys (set by mapStepsToJoyride) and are translated here; step copy may
 * contain static markup like <br /> from the translation bundles.
 */
export const ProductTourTooltip = ({ index, size, isLastStep, step, controls, tooltipProps }: TooltipRenderProps) => {
    const { t, i18n } = useTranslation();
    const speech = useTourStepSpeech(i18n, index, String(step.title), String(step.content));
    const speechLabel = t(speech.reading ? 'productTour.speech.stop' : 'productTour.speech.read');

    const connections = useContext(TourConnectionsContext);
    const [previewOpen, setPreviewOpen] = useState(false);
    const data = (step.data ?? {}) as TooltipStepData;
    const nextLabel = isLastStep ? t('productTour.done') : t('productTour.next');
    // The highlighted control does the action. Skipping uses the normal
    // forward navigation without touching that control. A disabled control
    // falls back to "Weiter".
    const stepTarget = typeof step.target === 'string' ? step.target : undefined;
    const clickTarget = data.advanceOn?.target ? tourTargetSelector(data.advanceOn.target) : stepTarget;
    const clickBlocked = useTargetDisabled(data.advanceOn ? clickTarget : undefined);
    const showNext = !data.advanceOn || clickBlocked;
    const showBack = index > 0 && !data.hideBack;
    const position = data.progress?.position ?? index;
    const total = data.progress?.total ?? size;
    const advance = () => {
        speech.stop();
        controls.next();
    };

    return (
        <div className="productTourTooltip" role="alertdialog" aria-label={t(String(step.title))} {...tooltipProps}>
            <div className="productTourTooltip__header">
                <h2 className="productTourTooltip__title">{t(String(step.title))}</h2>
                <div className="productTourTooltip__headerActions">
                    {speech.available && (
                        <IconButton
                            icon={speech.reading ? <StopOutlinedIcon /> : <VolumeUpOutlinedIcon />}
                            ariaLabel={speechLabel}
                            title={speechLabel}
                            onClick={speech.toggle}
                            size={32}
                        />
                    )}
                    <button
                        type="button"
                        className="productTourTooltip__close"
                        onClick={() => {
                            speech.stop();
                            controls.skip('button_close');
                        }}
                        aria-label={t('productTour.close')}
                    >
                        <CloseRoundedIcon fontSize="small" aria-hidden="true" />
                    </button>
                </div>
            </div>
            <div
                className="productTourTooltip__content"
                // eslint-disable-next-line react/no-danger -- sanitized below; only inline formatting from the i18n bundles survives
                dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(t(String(step.content)), {
                        ALLOWED_TAGS: ['br', 'b', 'strong', 'i', 'em'],
                        ALLOWED_ATTR: [],
                    }),
                }}
            />
            {data.preview && (
                <>
                    <M3Button
                        variant="tonal"
                        icon={<VisibilityOutlinedIcon />}
                        onClick={() => setPreviewOpen(true)}
                        className="productTourTooltip__preview"
                    >
                        {t(tourPreviewKeys(data.preview).buttonKey)}
                    </M3Button>
                    <TourPreviewDialog id={data.preview} open={previewOpen} onClose={() => setPreviewOpen(false)} />
                </>
            )}
            {isLastStep && data.followUp && !connections?.related.length && (
                <M3Button
                    variant="tonal"
                    className="productTourTooltip__preview"
                    onClick={() => {
                        data.followUp?.select();
                        speech.stop();
                        controls.next();
                    }}
                >
                    {t(data.followUp.labelKey)}
                </M3Button>
            )}
            {data.advanceOn &&
                (clickBlocked ? (
                    <p className="productTourTooltip__actionHint">
                        <TouchAppOutlinedIcon aria-hidden />
                        {t('productTour.clickUnavailable')}
                    </p>
                ) : (
                    // The pulsing control shows where to click; screen readers get it in words.
                    <p className="productTourTooltip__srOnly">{t('productTour.clickToContinue')}</p>
                ))}
            <div className="productTourTooltip__actions">
                {showBack && (
                    <Button
                        item={{
                            label: t('productTour.back'),
                            type: BUTTON_TYPES.SECONDARY,
                        }}
                        buttonHandle={() => {
                            speech.stop();
                            controls.prev();
                        }}
                        className="productTourTooltip__back"
                    />
                )}
                {showNext ? (
                    <Button
                        item={{
                            label: nextLabel,
                            type: BUTTON_TYPES.PRIMARY,
                        }}
                        buttonHandle={advance}
                        className="productTourTooltip__next"
                    />
                ) : (
                    <M3Button variant="text" onClick={advance} className="productTourTooltip__next">
                        {t('productTour.skipStep')}
                    </M3Button>
                )}
            </div>
            {connections && (
                <details key={index} open={isLastStep || undefined} className="productTourTooltip__connections">
                    <summary>{t('productTour.connection.related')}</summary>
                    {connections.related.map(({ tour, benefitKey }) => (
                        <div key={tour.id}>
                            <M3Button variant="text" onClick={() => connections.leaveStep(index, tour.id)}>
                                {t(tour.titleKey)}
                            </M3Button>
                            <p>{t(benefitKey)}</p>
                        </div>
                    ))}
                    <M3Button variant="text" onClick={() => connections.leaveStep(index)}>
                        {t('productTour.connection.overview')}
                    </M3Button>
                </details>
            )}
            <div className="productTourTooltip__footer">
                <span className="productTourTooltip__progress" aria-live="polite">
                    {`${t('productTour.step')} ${position + 1} ${t('productTour.of')} ${total}`}
                </span>
                <div className="productTourTooltip__bullets" aria-hidden="true">
                    {Array.from({ length: total }, (_, bulletIndex) => (
                        <span
                            key={bulletIndex}
                            className={
                                bulletIndex === position
                                    ? 'productTourTooltip__bullet productTourTooltip__bullet--active'
                                    : 'productTourTooltip__bullet'
                            }
                        />
                    ))}
                </div>
            </div>
        </div>
    );
};
