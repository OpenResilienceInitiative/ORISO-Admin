import { useEffect, useState } from 'react';
import { CloseOutlined } from '@ant-design/icons';
import DOMPurify from 'dompurify';
import TouchAppOutlinedIcon from '@mui/icons-material/TouchAppOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useTranslation } from 'react-i18next';
import type { TooltipRenderProps } from 'react-joyride';
import { Button, BUTTON_TYPES } from '../button/Button';
import { M3Button } from '../M3Button';
import { TourPreviewDialog } from './previews/TourPreviewDialog';
import { tourPreviewKeys } from './previews/tourPreviews';
import { isTargetDisabled } from './targetReadiness';
import { tourTargetSelector } from './tourEngine';
import type { TourPreviewId, TourStep } from './types';

interface TooltipStepData {
    advanceOn?: TourStep['advanceOn'];
    hideBack?: boolean;
    preview?: TourPreviewId;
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
    const { t } = useTranslation();

    const [previewOpen, setPreviewOpen] = useState(false);
    const data = (step.data ?? {}) as TooltipStepData;
    const nextLabel = isLastStep ? t('productTour.done') : t('productTour.next');
    // A click step finishes through the highlighted control, not "Weiter";
    // after a click that navigated there is no way back. A control that is
    // disabled right now (licence limit, missing rights) falls back to "Weiter".
    const stepTarget = typeof step.target === 'string' ? step.target : undefined;
    const clickTarget = data.advanceOn?.target ? tourTargetSelector(data.advanceOn.target) : stepTarget;
    const clickBlocked = useTargetDisabled(data.advanceOn ? clickTarget : undefined);
    const showNext = !data.advanceOn || clickBlocked;
    const showBack = index > 0 && !data.hideBack;
    const position = data.progress?.position ?? index;
    const total = data.progress?.total ?? size;

    return (
        <div className="productTourTooltip" role="alertdialog" aria-label={t(String(step.title))} {...tooltipProps}>
            <div className="productTourTooltip__header">
                <h2 className="productTourTooltip__title">{t(String(step.title))}</h2>
                <button
                    type="button"
                    className="productTourTooltip__close"
                    onClick={() => controls.skip('button_close')}
                    aria-label={t('productTour.close')}
                >
                    <CloseOutlined aria-hidden="true" />
                </button>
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
                        buttonHandle={() => controls.prev()}
                        className="productTourTooltip__back"
                    />
                )}
                {showNext && (
                    <Button
                        item={{
                            label: nextLabel,
                            type: BUTTON_TYPES.PRIMARY,
                        }}
                        buttonHandle={() => controls.next()}
                        className="productTourTooltip__next"
                    />
                )}
            </div>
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
