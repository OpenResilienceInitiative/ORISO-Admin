import { Modal as AntModal } from 'antd';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { ReactNode, useEffect } from 'react';
import styles from './styles.module.scss';

import { DialogButton } from './DialogButton';

export { DialogButton };

export interface ModalProps {
    /** Pass explicitly to keep the dialog mounted through dismissal and restore trigger focus. */
    open?: boolean;
    titleKey?: string;
    titleKeyOptions?: Record<string, unknown>;
    /** Raw title node for dynamic titles that are not an i18n key. Ignored if `titleKey` is set. */
    title?: ReactNode;
    /**
     * One sentence under the title saying what the dialog is FOR — part of the
     * house card-box anatomy (icon → title → description), not decoration. A
     * title alone names the thing; it does not tell an admin why they are here.
     * Optional so the short confirm dialogs, whose `contentKey` IS the sentence,
     * stay unchanged.
     */
    descriptionKey?: string;
    descriptionKeyOptions?: Record<string, unknown>;
    /** Raw description node when the text is not an i18n key. Ignored if `descriptionKey` is set. */
    description?: ReactNode;
    cancelLabelKey?: string;
    okLabelKey?: string;
    contentKey?: string;
    contentKeyOptions?: Record<string, unknown>;
    children?: ReactNode;
    onConfirm?: () => void;
    onClose?: () => void;
    /**
     * Dismiss gestures (X button, Escape, mask click) when they must behave
     * differently from the Cancel text button — e.g. a sub-view whose Cancel
     * goes back one step while X closes the whole dialog. Defaults to
     * `onClose`, so existing dialogs keep one close path.
     */
    onDismiss?: () => void;
    /** Id of an element describing the confirm button (e.g. why it is disabled). */
    confirmDescribedBy?: string;
    /** Custom footer content; replaces the standard text-button actions. */
    footer?: ReactNode;
    width?: number | string;
    /** Layer for dialogs opened above an application overlay. */
    zIndex?: number;
    /** Stable selector for tests that need to inspect the positioned modal wrapper. */
    wrapperTestId?: string;
    /** Optional 32px hero icon centered above the title (M3 basic dialog). */
    icon?: ReactNode;
    /** Full-width divider between content and actions. Defaults to true. */
    showDivider?: boolean;
    /** Disables the confirm text button (e.g. while submitting). */
    confirmDisabled?: boolean;
    /** Shows the spinner on the confirm button and disables it while a request is pending. */
    confirmLoading?: boolean;
    /**
     * Neither Cancel nor a dismiss gesture closes the dialog: for the time a request runs that
     * closing would not stop, so that nobody takes the closed dialog for a cancelled action.
     */
    closeDisabled?: boolean;
    /** Show the top-right close (X) affordance. Defaults to true. */
    closable?: boolean;
    /**
     * Clicking the mask dismisses the dialog. Defaults to true. Set false for
     * a GATE dialog whose whole point is that there is no way past it.
     */
    maskClosable?: boolean;
    /** Escape dismisses the dialog. Defaults to true; see {@link maskClosable}. */
    keyboard?: boolean;
    /** Extra class on the dialog root, for per-dialog sheet rules (e.g. a viewport bound). */
    className?: string;
    /**
     * Lets the description use the dialog's full width instead of the 52ch reading
     * cap. For wide working dialogs (the 1080px editor sheets) only, where the cap
     * leaves the sentence as a narrow column over a much wider body. Confirm
     * dialogs keep the cap.
     */
    descriptionFullWidth?: boolean;
    /** Scroll the body within the viewport while keeping header and footer visible. */
    scrollableBody?: boolean;
}

/**
 * Standard M3 basic dialog (Design-System M3_ORISO, node 60942-12062).
 * Renders the house anatomy — hero icon, centered headline-small title,
 * body-medium content, divider and right-aligned M3 text buttons — so every
 * confirm/delete dialog across the admin looks identical. Pass `footer` only
 * for genuinely custom action rows.
 */
export const Modal = ({
    open = true,
    titleKey,
    titleKeyOptions,
    title,
    descriptionKey,
    descriptionKeyOptions,
    description,
    okLabelKey,
    cancelLabelKey,
    children,
    onConfirm,
    onClose,
    onDismiss,
    confirmDescribedBy,
    contentKey,
    contentKeyOptions,
    footer,
    width,
    zIndex,
    wrapperTestId,
    icon,
    showDivider = true,
    confirmDisabled = false,
    confirmLoading = false,
    closeDisabled = false,
    closable = true,
    maskClosable = true,
    keyboard = true,
    className,
    descriptionFullWidth = false,
    scrollableBody = false,
}: ModalProps) => {
    const { t } = useTranslation();

    // The dialog is always open and goes away when its parent removes it, so antd never restores
    // focus. Give it back to whatever opened the dialog, unless focus has moved on by itself.
    useEffect(() => {
        const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        return () => {
            window.setTimeout(() => {
                const now = document.activeElement;
                if (opener?.isConnected && (now === null || now === document.body)) opener.focus();
            });
        };
    }, []);

    const hasStandardActions = Boolean(cancelLabelKey || okLabelKey);

    const standardActions = hasStandardActions ? (
        <div className={styles.actions}>
            {cancelLabelKey && (
                <button type="button" className={styles.actionButton} disabled={closeDisabled} onClick={onClose}>
                    {t(cancelLabelKey)}
                </button>
            )}
            {okLabelKey && (
                <DialogButton
                    primary
                    aria-describedby={confirmDescribedBy}
                    disabled={confirmDisabled}
                    loading={confirmLoading}
                    onClick={onConfirm}
                >
                    {t(okLabelKey)}
                </DialogButton>
            )}
        </div>
    ) : null;

    const resolvedFooter = footer ?? standardActions;

    return (
        <AntModal
            className={classNames(styles.modal, { [styles.scrollableBody]: scrollableBody }, className)}
            styles={{
                mask: {
                    background: 'var(--admin-dialog-scrim, rgba(255, 255, 255, 0.8))',
                    backdropFilter: 'blur(4px)',
                },
            }}
            title={
                titleKey || title ? (
                    <div className={styles.titleBlock}>
                        {icon && (
                            <span className={styles.heroIcon} aria-hidden>
                                {icon}
                            </span>
                        )}
                        <div className={styles.title}>{titleKey ? t(titleKey, titleKeyOptions) : title}</div>
                        {(descriptionKey || description) && (
                            <p
                                className={classNames(styles.description, {
                                    [styles.descriptionFullWidth]: descriptionFullWidth,
                                })}
                            >
                                {descriptionKey ? t(descriptionKey, descriptionKeyOptions) : description}
                            </p>
                        )}
                    </div>
                ) : null
            }
            open={open}
            destroyOnHidden
            centered
            maskClosable={maskClosable && !closeDisabled}
            keyboard={keyboard && !closeDisabled}
            closable={closable && !closeDisabled}
            onCancel={onDismiss ?? onClose}
            footer={
                resolvedFooter ? (
                    <>
                        {showDivider && <div className={styles.divider} aria-hidden />}
                        {/* The Modal owns footer padding so custom footers can never sit
                            flush against the 28px rounded surface (which used to clip them). */}
                        <div className={styles.footerBody}>{resolvedFooter}</div>
                    </>
                ) : null
            }
            width={width}
            zIndex={zIndex}
            wrapProps={wrapperTestId ? { 'data-testid': wrapperTestId } : undefined}
            afterClose={() => {
                document.querySelectorAll('.ant-modal-root:empty').forEach((root) => root.remove());
            }}
        >
            {contentKey && t(contentKey, contentKeyOptions)}
            {children}
        </AntModal>
    );
};
