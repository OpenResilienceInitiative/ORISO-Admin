import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    useSyncExternalStore,
    type FocusEvent,
    type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Snackbar } from './Snackbar';
import { jumpTo } from './snackbarJump';
import { snackbarStore, type SnackbarAction, type SnackbarItem, type SnackbarStore } from './snackbarStore';
import styles from './SnackbarHost.module.scss';

export interface SnackbarHostProps {
    /** Defaults to the app-wide store. Stories and tests pass their own. */
    store?: SnackbarStore;
    /** Where to render. Defaults to `document.body`; Storybook docs pass a local frame. */
    container?: HTMLElement | null;
    /** Keep the host inside its container instead of the viewport (stories showing the stack in a frame). */
    contained?: boolean;
}

interface SlotProps {
    store: SnackbarStore;
    item: SnackbarItem;
    /** Place in the stack, oldest first. The newest is nearest the corner. */
    order: number;
}

/**
 * One visible pop-up and its timer. Success and info time out (4 to 6 s); everything else stays
 * until it is dismissed or acted on. The timer stops while the pointer is over the pop-up or focus
 * is inside it (WCAG 2.2.1), so an action never disappears under a keyboard user.
 */
const SnackbarSlot = ({ store, item, order }: SlotProps) => {
    const { t } = useTranslation();
    // Hover and focus are two reasons to wait: leaving with the mouse must not restart the timer while
    // focus is still inside the pop-up, and the other way round.
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const paused = hovered || focused;
    const remaining = useRef<number | null>(null);
    const startedAt = useRef(0);

    // A refreshed pop-up is a new object under the same key: it starts with its full time again, and its
    // buttons stay mounted so a keyboard user keeps focus. Hover and focus are real state, not reset.
    useEffect(() => {
        remaining.current = item.durationMs;
    }, [item]);

    useEffect(() => {
        if (item.durationMs === null || paused || remaining.current === null) return undefined;
        startedAt.current = Date.now();
        const { key } = item;
        const timer = window.setTimeout(() => store.close('timeout', key), remaining.current);
        return () => {
            window.clearTimeout(timer);
            if (remaining.current !== null) {
                remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
            }
        };
    }, [item, paused, store]);

    const hover = useCallback(() => setHovered(true), []);
    const unhover = useCallback(() => setHovered(false), []);
    const focus = useCallback(() => setFocused(true), []);
    const blur = useCallback((event: FocusEvent<HTMLDivElement>) => {
        // Moving between the buttons of one pop-up is still "focus inside".
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
    }, []);
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Escape') {
            event.stopPropagation();
            store.close('dismiss', item.key);
        }
    };

    // "Ansehen" is its own link under the message, not an action slot: it fits next to two real actions.
    const { jump } = item;
    const jumpLink: SnackbarAction | undefined = jump && {
        label: jump.label ?? t('snackbar.jump'),
        onClick: () => jumpTo(jump),
    };
    // Every pop-up has a title. One that came with only a sentence (a plain toast) gets one by severity.
    const lone = !item.description;
    const title = lone ? t(`snackbar.title.${item.severity}`) : item.title;
    const description = lone ? item.title : item.description;

    return (
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- only forwards the pointer, focus and key events of the buttons inside
        <div
            className={styles.item}
            style={{ order }}
            data-snackbar-key={item.key}
            onMouseEnter={hover}
            onMouseLeave={unhover}
            onFocus={focus}
            onBlur={blur}
            onKeyDown={onKeyDown}
        >
            <Snackbar
                message={title}
                description={description}
                severity={item.severity}
                action={item.action}
                secondaryAction={item.secondaryAction}
                jump={jumpLink}
                testId={item.testId}
                dismissible
                onClose={() => store.close('dismiss', item.key)}
                onActionDone={() => store.close('action', item.key)}
            />
        </div>
    );
};

/**
 * Renders the pop-ups the store says are visible. Mount once, near the root of the app.
 *
 * - A classic toast stack at the bottom right of the screen (phones: along the bottom), up to four
 *   at once, newest nearest the corner, with a gap. The rest wait in the store's queue.
 * - Two permanent live regions: `status` (polite) for everything, `alert` (assertive) for errors.
 *   They exist before a message arrives, which is what makes screen readers announce it.
 * - Every pop-up has a close button; Escape closes it when focus is inside. Focus is never moved
 *   to a pop-up.
 */
export const SnackbarHost = ({ store = snackbarStore, container, contained = false }: SnackbarHostProps) => {
    const { t } = useTranslation();
    const { visible } = useSyncExternalStore(store.subscribe, store.getState, store.getState);
    const hostRef = useRef<HTMLDivElement>(null);
    const lastOutside = useRef<HTMLElement | null>(null);
    const focusWasInside = useRef(false);

    // Keyboard access. The host sits at the end of the page, so a pop-up that stays (an error) would be
    // the last thing a keyboard user reaches by Tab. Alt+T jumps to the newest one; closing it gives
    // focus back to where it came from.
    useEffect(() => {
        const inside = (node: EventTarget | null) => node instanceof Node && !!hostRef.current?.contains(node);
        const onFocusIn = (event: globalThis.FocusEvent) => {
            if (inside(event.target)) focusWasInside.current = true;
            else if (event.target instanceof HTMLElement) {
                lastOutside.current = event.target;
                focusWasInside.current = false;
            }
        };
        // A click on a part of the page that cannot take focus drops focus to <body> without a focusin:
        // the person chose to leave the pop-up, so nothing should be given back later.
        const onPointerDown = (event: PointerEvent) => {
            if (!inside(event.target)) focusWasInside.current = false;
        };
        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            if (!event.altKey || event.code !== 'KeyT') return;
            // The newest pop-up that is actually shown: during a product tour status pop-ups are hidden,
            // and a hidden element cannot take focus, so Alt+T must reach the visible error instead.
            const nodes = Array.from(hostRef.current?.querySelectorAll<HTMLElement>('[data-snackbar-key]') ?? []);
            const shown = (key: string) => {
                const node = nodes.find((candidate) => candidate.dataset.snackbarKey === key);
                return node && window.getComputedStyle(node).visibility !== 'hidden' ? node : undefined;
            };
            const element = store
                .getState()
                .visible.map((item) => item.key)
                .reverse()
                .map(shown)
                .find(Boolean);
            const button = element?.querySelector<HTMLElement>('button');
            if (!button) return;
            event.preventDefault();
            button.focus();
        };
        document.addEventListener('focusin', onFocusIn);
        document.addEventListener('pointerdown', onPointerDown, true);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('focusin', onFocusIn);
            document.removeEventListener('pointerdown', onPointerDown, true);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [store]);

    // A pop-up that had focus is gone (closed, acted on, timed out): focus would fall to <body>, which
    // sends a keyboard user back to the top of the page. Return it to where it was.
    useLayoutEffect(() => {
        if (!focusWasInside.current) return;
        const active = document.activeElement;
        if (active && active !== document.body && hostRef.current?.contains(active)) return;
        focusWasInside.current = false;
        const back = lastOutside.current;
        if (back?.isConnected) back.focus();
    }, [visible]);

    // On phones the stack spans the bottom and would cover the last buttons of a page. The page leaves
    // room for it: a spacer after the app, as high as the stack, lets the person scroll the last buttons
    // above the pop-ups. A spacer (not padding) because a body with a fixed height cannot grow.
    useEffect(() => {
        const element = hostRef.current;
        if (!element || contained || typeof ResizeObserver === 'undefined') return undefined;
        const phone = window.matchMedia?.('(max-width: 599px)');
        const spacer = document.createElement('div');
        spacer.setAttribute('aria-hidden', 'true');
        spacer.setAttribute('data-snackbar-spacer', '');
        document.body.appendChild(spacer);
        const apply = () => {
            const inset = phone?.matches ? Math.ceil(element.getBoundingClientRect().height) : 0;
            spacer.style.height = `${inset}px`;
        };
        const observer = new ResizeObserver(apply);
        observer.observe(element);
        phone?.addEventListener?.('change', apply);
        return () => {
            observer.disconnect();
            phone?.removeEventListener?.('change', apply);
            spacer.remove();
        };
    }, [contained]);

    let target = container;
    if (target === undefined) target = typeof document === 'undefined' ? null : document.body;
    if (!target) return null;
    const slots = (errors: boolean) =>
        visible.map((item, order) =>
            (item.severity === 'error') === errors ? (
                <SnackbarSlot key={item.key} store={store} item={item} order={order} />
            ) : null,
        );
    return createPortal(
        <div
            ref={hostRef}
            className={`${styles.host} ${contained ? styles.contained : ''}`}
            data-testid="snackbar-host"
            role="region"
            aria-label={t('snackbar.region')}
        >
            <div
                role="status"
                aria-live="polite"
                aria-atomic="false"
                className={`${styles.region} ${styles.statusRegion}`}
            >
                {slots(false)}
            </div>
            <div role="alert" aria-atomic="false" className={styles.region}>
                {slots(true)}
            </div>
        </div>,
        target,
    );
};

export default SnackbarHost;
