import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import CloseIcon from '@mui/icons-material/Close';
import classNames from 'classnames';
import { Link } from 'react-router-dom';
import styles from './m3FabMenu.module.scss';

export interface M3FabMenuItem {
    /** Stable key; also what `onSelect` reports and what `activeKey` matches. */
    key: string;
    label: string;
    /** One supporting sentence under the label; read as the pill's description, not its name. */
    description?: string;
    /** Single-colour glyph — it inherits the pill's text colour. */
    icon?: ReactNode;
    /** Filled glyph for the currently selected item; falls back to `icon`. */
    selectedIcon?: ReactNode;
    /** Route. Without it the pill renders as a plain button. */
    to?: string;
    /**
     * Colour of this pill in an action menu. The tone follows the ACTION, not
     * the current value: "activate" is primary, "deactivate" is neutral, whatever
     * the feature is set to right now (#992). Falls back to the menu `tone`.
     * `surface`: a calm list entry (raised surface, brand only on the icon) for long lists such as the
     * tours, where nine brand-filled pills read as one dark red wall (#1724).
     */
    tone?: 'primary' | 'neutral' | 'surface';
}

export interface M3FabMenuProps {
    /** Destinations, in the order the design shows them (top to bottom). */
    items: M3FabMenuItem[];
    /**
     * Account-level entries — rendered below the destinations behind a divider,
     * because they are not places in the same sense (Frank, 2026-08-07).
     */
    footerItems?: M3FabMenuItem[];
    activeKey?: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Accessible name of the FAB while closed, e.g. "Menü öffnen". */
    openLabel: string;
    /** Accessible name while open, e.g. "Menü schließen". */
    closeLabel: string;
    onSelect?: (key: string) => void;
    className?: string;
    /** Navigation keeps the existing palette; action menus use the compact policy-control palette. */
    variant?: 'navigation' | 'action';
    /**
     * Closed/action colour of the FAB communicates the selected boolean value
     * without relying on the glyph. Items without their own `tone` inherit it.
     */
    tone?: 'primary' | 'neutral';
    /** Optional value glyph for an action FAB; menu entries retain their own policy-mode glyphs. */
    triggerIcon?: ReactNode;
    disabled?: boolean;
}

/**
 * The page FAB and the destination stack it opens. Action-menu placement follows
 * the Design System Menu Top/Menu Bottom variants (Figma 61636:7431).
 *
 * Closed, the FAB carries the icon of the destination you are on — it is a
 * "you are here" marker as much as a menu handle. Open, it becomes the close
 * button and the destinations stack above it, right-aligned, within thumb reach.
 *
 * The component owns no navigation: it reports selections and lets its parent
 * decide. Open state is controlled, so the bar can coordinate it with the
 * search row.
 */
export const M3FabMenu = ({
    activeKey,
    className,
    closeLabel,
    footerItems = [],
    items,
    onOpenChange,
    onSelect,
    open,
    openLabel,
    variant = 'navigation',
    tone = 'primary',
    triggerIcon,
    disabled = false,
}: M3FabMenuProps) => {
    const menuId = useId();
    const rootRef = useRef<HTMLDivElement>(null);
    const fabRef = useRef<HTMLButtonElement>(null);
    const stackRef = useRef<HTMLUListElement>(null);
    const [opensDownward, setOpensDownward] = useState(false);
    const [stackMaxHeight, setStackMaxHeight] = useState<number>();
    const [stackMaxWidth, setStackMaxWidth] = useState<number>();
    const [stackInlineOffset, setStackInlineOffset] = useState(0);
    const [showScrollHint, setShowScrollHint] = useState(false);
    const updateScrollHint = useCallback(() => {
        const stack = stackRef.current;
        if (!stack) {
            setShowScrollHint(false);
            return;
        }
        // Ignore the hint itself: its flex gap must not keep the hint alive
        // after the last real option has scrolled fully into view.
        const lastOption = Array.from(stack.children)
            .reverse()
            .find((child) => !child.hasAttribute('data-admin-fab-scroll-hint'));
        const visibleBottom = stack.getBoundingClientRect().top + stack.clientTop + stack.clientHeight;
        setShowScrollHint(Boolean(lastOption && lastOption.getBoundingClientRect().bottom > visibleBottom + 1));
    }, []);
    // The account entries are destinations too: standing on "Konto" and closing
    // the menu left the FAB empty, because only `items` was searched.
    const activeItem = [...items, ...footerItems].find((item) => item.key === activeKey);

    const close = useCallback(
        (returnFocus = true) => {
            onOpenChange(false);

            if (returnFocus) {
                fabRef.current?.focus();
            }
        },
        [onOpenChange],
    );

    useLayoutEffect(() => {
        if (!open || variant !== 'action') {
            setOpensDownward(false);
            setStackMaxHeight(undefined);
            setStackMaxWidth(undefined);
            setStackInlineOffset(0);
            setShowScrollHint(false);
            return undefined;
        }

        const updatePlacement = () => {
            const stack = stackRef.current;
            const fabRect = fabRef.current?.getBoundingClientRect();
            if (!stack || !fabRect) return;

            // An action menu is absolutely positioned inside the settings deck.
            // Every scroll/clip ancestor limits it just as the viewport does.
            let visibleTop = 0;
            let visibleBottom = window.innerHeight;
            let visibleLeft = 0;
            let visibleRight = window.innerWidth;
            let ancestor = rootRef.current?.parentElement;
            while (ancestor) {
                const { overflowX, overflowY } = window.getComputedStyle(ancestor);
                const clipped = ['auto', 'scroll', 'hidden', 'clip'];
                const rect = ancestor.getBoundingClientRect();
                if (clipped.includes(overflowY) && ancestor.clientHeight > 0) {
                    const top = rect.top + ancestor.clientTop;
                    visibleTop = Math.max(visibleTop, top);
                    visibleBottom = Math.min(visibleBottom, top + ancestor.clientHeight);
                }
                if (clipped.includes(overflowX) && ancestor.clientWidth > 0) {
                    const left = rect.left + ancestor.clientLeft;
                    visibleLeft = Math.max(visibleLeft, left);
                    visibleRight = Math.min(visibleRight, left + ancestor.clientWidth);
                }
                ancestor = ancestor.parentElement;
            }
            // Sticky page headers and the floating mobile navigation are not
            // ancestors, but they cover the same screen area as the menu.
            document.querySelectorAll<HTMLElement>('[data-admin-page-header]').forEach((header) => {
                const rect = header.getBoundingClientRect();
                const headerStyle = window.getComputedStyle(header);
                if (
                    headerStyle.position === 'sticky' &&
                    headerStyle.visibility !== 'hidden' &&
                    rect.width > 0 &&
                    rect.height > 0 &&
                    rect.bottom <= fabRect.top &&
                    rect.right > visibleLeft &&
                    rect.left < visibleRight
                ) {
                    visibleTop = Math.max(visibleTop, rect.bottom);
                }
            });
            const mobileNav = document.querySelector<HTMLElement>('[data-admin-mobile-nav]');
            if (mobileNav) {
                const rect = mobileNav.getBoundingClientRect();
                if (
                    window.getComputedStyle(mobileNav).visibility !== 'hidden' &&
                    rect.width > 0 &&
                    rect.height > 0 &&
                    rect.top < visibleBottom
                ) {
                    visibleBottom = Math.max(visibleTop, rect.top);
                }
            }
            // A scrolled ancestor can carry the trigger out of its visible
            // area. No placement keeps the stack attached to a hidden FAB
            // inside those bounds, so close without scrolling back to it.
            if (fabRect.height > 0 && (fabRect.bottom <= visibleTop || fabRect.top >= visibleBottom)) {
                close(false);
                return;
            }
            // CSS adds an 8px gap at the FAB; keep another 8px at the visible edge.
            const edgeAndTriggerGap = 16;
            const spaceAbove = Math.max(0, fabRect.top - visibleTop - edgeAndTriggerGap);
            const spaceBelow = Math.max(0, visibleBottom - fabRect.bottom - edgeAndTriggerGap);
            // `scrollHeight` stays at the natural five-action height even when
            // the stack is already capped by a previous placement. Comparing
            // the rendered rectangle would otherwise make a clipped menu look
            // as though it fitted and could select the smaller viewport gap.
            const naturalStackHeight = stack.scrollHeight || stack.getBoundingClientRect().height;
            const downward = naturalStackHeight > spaceAbove && spaceBelow > spaceAbove;
            setOpensDownward(downward);
            setStackMaxHeight(downward ? spaceBelow : spaceAbove);

            // Action menus are right-aligned to their FAB. On narrow cards the
            // longest translated label can therefore extend beyond the left
            // viewport edge even though the card itself has the correct inset.
            // Keep the whole stack between the same six-pixel mobile gutters.
            const viewportInset = 6;
            const availableWidth = Math.max(0, visibleRight - visibleLeft - viewportInset * 2);
            setStackMaxWidth(availableWidth);
            const naturalStackWidth = Math.min(
                stack.scrollWidth || stack.getBoundingClientRect().width,
                availableWidth,
            );
            const minimumRightEdge = visibleLeft + viewportInset + naturalStackWidth;
            const maximumRightEdge = visibleRight - viewportInset;
            const targetRightEdge = Math.min(Math.max(fabRect.right, minimumRightEdge), maximumRightEdge);
            setStackInlineOffset(targetRightEdge - fabRect.right);
            updateScrollHint();
        };

        // A scrollable settings deck can move the FAB from the top to the
        // bottom edge without resizing the viewport. Capture scroll events
        // from nested containers as well, then flip before the stack collides.
        let placementFrame: number | undefined;
        const schedulePlacement = () => {
            if (placementFrame !== undefined) return;

            placementFrame = window.requestAnimationFrame(() => {
                placementFrame = undefined;
                updatePlacement();
            });
        };

        updatePlacement();
        window.addEventListener('resize', schedulePlacement);
        window.addEventListener('scroll', schedulePlacement, true);
        const stackResizeObserver =
            typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(schedulePlacement);
        if (stackRef.current) stackResizeObserver?.observe(stackRef.current);
        document
            .querySelectorAll<HTMLElement>('[data-admin-page-header], [data-admin-mobile-nav]')
            .forEach((element) => {
                stackResizeObserver?.observe(element);
            });
        // A settings pane can be resized without a window resize; its clip
        // bounds must be recalculated even if the menu itself has not changed.
        let observedAncestor = rootRef.current?.parentElement;
        while (observedAncestor) {
            stackResizeObserver?.observe(observedAncestor);
            observedAncestor = observedAncestor.parentElement;
        }
        // Option content can change while the menu stays open (a longer
        // description replaces a short one) without resizing the capped stack.
        // Observe the options themselves and their text, so the scroll cue and
        // placement are remeasured even on overlay-scrollbar platforms.
        const observeOptions = () => {
            stackRef.current
                ?.querySelectorAll<HTMLElement>(':scope > li')
                .forEach((option) => stackResizeObserver?.observe(option));
        };
        observeOptions();
        const contentObserver =
            typeof MutationObserver === 'undefined'
                ? undefined
                : new MutationObserver(() => {
                      observeOptions();
                      schedulePlacement();
                  });
        if (stackRef.current) {
            contentObserver?.observe(stackRef.current, { characterData: true, childList: true, subtree: true });
        }
        let active = true;
        document.fonts?.ready
            .then(() => {
                if (active) schedulePlacement();
            })
            .catch(() => undefined);
        return () => {
            active = false;
            if (placementFrame !== undefined) window.cancelAnimationFrame(placementFrame);
            stackResizeObserver?.disconnect();
            contentObserver?.disconnect();
            window.removeEventListener('resize', schedulePlacement);
            window.removeEventListener('scroll', schedulePlacement, true);
        };
    }, [close, items.length, footerItems.length, open, updateScrollHint, variant]);

    useEffect(() => {
        if (!open || disabled) return;

        // Action menus are placed inside the visible bounds before focus moves,
        // so focusing must not scroll the deck. Navigation menus skip placement:
        // keep normal focus scrolling so a clipped first destination is revealed.
        stackRef.current
            ?.querySelector<HTMLElement>('a:not([aria-disabled="true"]), button:not(:disabled)')
            ?.focus(variant === 'action' ? { preventScroll: true } : undefined);
    }, [disabled, footerItems.length, items.length, open, variant]);

    // Escape and a click outside close the menu. Pointer-down rather than click,
    // so a tap that starts outside never also activates what is underneath.
    // Both listeners sit on the document: Escape has to work while focus is on
    // a pill, on the FAB, or nowhere in particular.
    useEffect(() => {
        if (!open) {
            return undefined;
        }

        const onPointerDown = (event: MouseEvent | TouchEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) {
                close(false);
            }
        };

        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                close();
            }
        };

        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('touchstart', onPointerDown);
        document.addEventListener('keydown', onKeyDown);

        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('touchstart', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [close, open]);

    const renderItem = (item: M3FabMenuItem, isFooter: boolean, index: number) => {
        const isActive = item.key === activeKey;
        // Index, not the free-form key: aria-describedby splits on whitespace.
        const descriptionId = item.description
            ? `${menuId}-${isFooter ? 'footer' : 'item'}-${index}-description`
            : undefined;
        const content = (
            <>
                {isActive ? item.selectedIcon ?? item.icon : item.icon}
                {item.description ? (
                    <span className={styles.itemText}>
                        <span className={styles.itemLabel}>{item.label}</span>
                        {/* aria-hidden keeps it out of the name; aria-describedby still reads it. */}
                        <span
                            className={classNames(styles.itemDescription, 'm3-body-medium')}
                            id={descriptionId}
                            aria-hidden
                        >
                            {item.description}
                        </span>
                    </span>
                ) : (
                    <span className={styles.itemLabel}>{item.label}</span>
                )}
            </>
        );
        const itemClassName = classNames(styles.item, {
            [styles.itemWithDescription]: Boolean(item.description),
            [styles.itemActive]: isActive,
            [styles.itemFooter]: isFooter,
            [styles.itemNeutral]: (item.tone ?? tone) === 'neutral',
            [styles.itemSurface]: item.tone === 'surface',
        });

        if (item.to) {
            return (
                <li key={item.key}>
                    <Link
                        className={itemClassName}
                        to={item.to}
                        aria-current={isActive ? 'page' : undefined}
                        aria-describedby={descriptionId}
                        aria-disabled={disabled || undefined}
                        tabIndex={disabled ? -1 : undefined}
                        onClick={(event) => {
                            if (disabled) {
                                event.preventDefault();
                                return;
                            }
                            onSelect?.(item.key);
                            close(false);
                        }}
                    >
                        {content}
                    </Link>
                </li>
            );
        }

        return (
            <li key={item.key}>
                <button
                    className={itemClassName}
                    type="button"
                    // Also on the button branch: which destination you are on
                    // must not depend on whether it was given a route.
                    aria-current={isActive ? 'page' : undefined}
                    aria-describedby={descriptionId}
                    disabled={disabled}
                    onClick={() => {
                        onSelect?.(item.key);
                        close(false);
                    }}
                >
                    {content}
                </button>
            </li>
        );
    };

    return (
        <div
            className={classNames(styles.root, className, {
                [styles.action]: variant === 'action',
                [styles.neutral]: tone === 'neutral',
                [styles.openDownward]: variant === 'action' && opensDownward,
            })}
            ref={rootRef}
        >
            {open && (
                <ul
                    className={styles.stack}
                    id={menuId}
                    data-admin-fab-menu-stack
                    data-placement={variant === 'action' && opensDownward ? 'bottom' : 'top'}
                    ref={stackRef}
                    onScroll={updateScrollHint}
                    style={{
                        maxHeight: stackMaxHeight,
                        maxWidth: stackMaxWidth,
                        transform: stackInlineOffset === 0 ? undefined : `translateX(${stackInlineOffset}px)`,
                    }}
                >
                    {items.map((item, index) => renderItem(item, false, index))}
                    {footerItems.map((item, index) => renderItem(item, true, index))}
                    {variant === 'action' && showScrollHint && (
                        <li className={styles.scrollHintAnchor} aria-hidden="true" data-admin-fab-scroll-hint>
                            <span className={styles.scrollHint}>↓</span>
                        </li>
                    )}
                </ul>
            )}
            <button
                className={styles.fab}
                ref={fabRef}
                type="button"
                aria-label={open ? closeLabel : openLabel}
                aria-expanded={open}
                aria-controls={open ? menuId : undefined}
                aria-haspopup="menu"
                data-admin-fab-menu-toggle
                disabled={disabled}
                onClick={() => onOpenChange(!open)}
            >
                {open ? <CloseIcon className={styles.fabGlyph} /> : triggerIcon ?? activeItem?.icon ?? null}
            </button>
        </div>
    );
};

export default M3FabMenu;
