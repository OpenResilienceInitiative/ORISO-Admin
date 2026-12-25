import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Form, FormInstance } from 'antd';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import { CardEditable } from '../../../../CardEditable';
import { coloursHelp } from './help';
import { ColorPresets } from './ColorPresets';
import { ContrastBadge, ContrastNotice } from '../../../../ContrastBadge';
import { MuiColorField } from '../../../../mui/MuiColorField';
import { MuiSliderField } from '../../../../mui/MuiSliderField';
import { M3Button } from '../../../../M3Button';
import { SideScrollerFooter } from '../../../../SideScrollerFooter';
import { useAppConfigContext } from '../../../../../context/useAppConfig';
import { usePublicTenantData } from '../../../../../hooks/usePublicTenantData.hook';
import { usePublicPlatformBranding } from '../../../../../hooks/usePlatformBranding.hook';
import { useTenantAppearanceFormData } from '../../../../../hooks/useTenantAppearanceFormData';
import { isReadOnlySetting } from '../../../../../utils/serverSettingsMeta';
import { computeOrisoPalette } from '../../../../../utils/theme/orisoScheme';
import { brandSeedCannotYieldPalette } from '../../../../../utils/theme/seedUsability';
import {
    buildSeedUpdate,
    getAccentDark,
    getAccentLight,
    getSignal,
    GREY_WARMTH_MAX,
    GREY_WARMTH_MIN,
    isGreyWarmth,
    readSeeds,
    TenantSeeds,
} from '../../../../../utils/themeSeeds';
import iphoneFrame from '../../../../../resources/img/theme-preview/iphone-14-pro.png';
import { ThemePreviewMock } from './ThemePreviewMock';
import styles from './styles.module.scss';
import { HintText } from '../../../../HintText';
import { normalizeHexColor } from '../../../../../utils/colorContrastRating';
import { Modal } from '../../../../Modal';

/** `greyWarmth` is optional so callers built before the field keep working (unlocked). */
interface ThemeLocks {
    accentDark: boolean;
    accentLight: boolean;
    signal: boolean;
    greyWarmth?: boolean;
}

const PLATFORM_TENANT_ID = '0';
const GREY_WARMTH_FIELD = ['theming', 'greyWarmth'];

interface ThemeBuilderProps {
    tenantId: string;
    readOnly?: boolean;
}

interface ThemeBuilderFormProps {
    form: FormInstance;
    storedSeeds: TenantSeeds;
    locks: ThemeLocks;
    editing: boolean;
    saveRejected?: boolean;
    platformGreyWarmth?: number | null;
    ownGreyWarmth?: number | null;
}

interface ThemeEditorModalProps {
    open: boolean;
    initialValues: Record<string, unknown>;
    storedSeeds: TenantSeeds;
    locks: ThemeLocks;
    /**
     * The platform's Grautonwärme from GET /tenant/public/platform, never the current domain's tenant.
     * Omit it when unknown or on the platform itself: then no reset and no "Folgt der Plattform".
     */
    platformGreyWarmth?: number | null;
    /**
     * The Träger's raw stored value (tenantadmin read): a number is its own choice, null means it
     * follows the platform, undefined means unknown (then no reset and no platform hint).
     */
    ownGreyWarmth?: number | null;
    onCancel: () => void;
    onSubmit: (values: any) => void;
    /** A save is running: the colours it sent must not be edited away underneath it. */
    saving?: boolean;
}

const seedIsTooPale = (seeds: TenantSeeds): boolean => {
    const accentDark = getAccentDark(seeds);
    return Boolean(accentDark && brandSeedCannotYieldPalette(accentDark));
};

const seedSignalTooClose = (seeds: TenantSeeds): boolean => {
    if (!getSignal(seeds) || !getAccentDark(seeds)) {
        return false;
    }
    return computeOrisoPalette(seeds).signalTooClose;
};

const SCROLL_EPSILON = 8;

/** The grey warmth in the draft form, else the stored one; null in the form means not set. */
const draftGreyWarmth = (formValue: number | null | undefined, storedSeeds: TenantSeeds): number | undefined => {
    if (isGreyWarmth(formValue)) {
        return formValue;
    }
    return formValue === undefined ? storedSeeds.greyWarmth : undefined;
};

/** "+4", "−4" (minus sign, read as "minus"), "0". */
export const formatGreyWarmth = (value: number): string => {
    if (value > 0) {
        return `+${value}`;
    }
    return value < 0 ? `\u2212${Math.abs(value)}` : '0';
};

const GREY_WARMTH_MARKS = [
    { value: GREY_WARMTH_MIN, label: 'settings.colors.greyWarmth.cool' },
    { value: 0, label: 'settings.colors.greyWarmth.neutral' },
    { value: GREY_WARMTH_MAX, label: 'settings.colors.greyWarmth.warm' },
];

/**
 * Grautonwärme (TenantService feat/grey-warmth-theming, ORISO-Frontend#2981): one slider −12 … +12.
 *
 * - Not set shows as neutral 0 with a hint.
 * - "Folgt der Plattform" only when the stored value is null (or a reset is pending) and the platform
 *   value is known. An own value equal to the platform's stays own (TenantService 9f2668f).
 * - "Wie Plattform" sends the platform's value, which the server stores as "follow the platform"
 *   when it differs from the stored own value.
 */
const GreyWarmthField = ({
    form,
    value,
    disabled,
    platformGreyWarmth,
    ownGreyWarmth,
}: {
    form: FormInstance;
    value?: number;
    disabled: boolean;
    platformGreyWarmth?: number | null;
    ownGreyWarmth?: number | null;
}) => {
    const { t } = useTranslation();
    const rootRef = useRef<HTMLDivElement>(null);
    const isSet = isGreyWarmth(value);
    // Both facts must be known: a guess would reset a Träger to another tenant's value.
    const originKnown = isGreyWarmth(platformGreyWarmth) && ownGreyWarmth !== undefined;
    // The stored value differs from the platform's: saving the platform value makes it inherit.
    const canInherit = originKnown && ownGreyWarmth !== platformGreyWarmth;
    const followsPlatform = isSet && canInherit && value === platformGreyWarmth;
    const offerReset = !disabled && canInherit && value !== platformGreyWarmth;
    let status: string | undefined;
    if (!isSet) {
        status = 'settings.colors.greyWarmth.unset';
    } else if (followsPlatform) {
        status = 'settings.colors.greyWarmth.inherited';
    }

    const resetToPlatform = () => {
        form.setFieldValue(GREY_WARMTH_FIELD, platformGreyWarmth);
        // The button goes away with the reset: keep the keyboard on the slider it changed.
        rootRef.current?.querySelector<HTMLInputElement>('input[type="range"]')?.focus();
    };

    return (
        <div className={styles.greyWarmth} ref={rootRef} data-testid="grey-warmth">
            <MuiSliderField
                name={GREY_WARMTH_FIELD}
                label="settings.colors.greyWarmth"
                help="settings.colors.greyWarmth.purpose"
                range={false}
                min={GREY_WARMTH_MIN}
                max={GREY_WARMTH_MAX}
                step={1}
                emptyValue={0}
                marks={GREY_WARMTH_MARKS}
                valueLabelFormat={formatGreyWarmth}
                disabled={disabled}
            />
            <div className={styles.greyWarmthStatus}>
                {/* Always mounted, so a screen reader hears the hint when it appears. */}
                <HintText aria-live="polite" data-testid="grey-warmth-status">
                    {status ? t(status) : ''}
                </HintText>
                {offerReset && (
                    <M3Button variant="text" onClick={resetToPlatform}>
                        {t('settings.colors.greyWarmth.reset')}
                    </M3Button>
                )}
            </div>
        </div>
    );
};

/** Pause after the last colour change before the draft phone takes the new colours. */
const PREVIEW_DEBOUNCE_MS = 300;

/**
 * The draft seeds the phone shows: they follow the form only after a pause, and only while the dark
 * accent is a full colour, so dragging the picker does not recolour the phone on every step and a
 * partial value never shows (review on ORISO-Frontend#2926).
 */
const useSettledPreviewSeeds = (seeds: TenantSeeds): TenantSeeds => {
    const [settled, setSettled] = useState(seeds);
    const key = [getAccentDark(seeds), getAccentLight(seeds), getSignal(seeds), seeds.greyWarmth].join('|');
    useEffect(() => {
        // Every change settles after the pause; a dark accent that is not a full colour yet keeps the
        // last full one, so edits of the other two colours are never dropped.
        const timer = window.setTimeout(
            () =>
                setSettled((previous) => ({
                    ...seeds,
                    accentDark: normalizeHexColor(getAccentDark(seeds))
                        ? getAccentDark(seeds)
                        : getAccentDark(previous),
                })),
            PREVIEW_DEBOUNCE_MS,
        );
        return () => window.clearTimeout(timer);
        // `key` stands for the three colours; `seeds` is a new object on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    return settled;
};

const getThemeRows = (tokens: Record<string, string>, t: (key: string) => string) => [
    {
        color: tokens['--oriso-app-accent-dark'],
        label: t('theme.builder.accentDarkColor'),
        description: t('theme.builder.purpose.accentDark'),
    },
    {
        color: tokens['--oriso-app-accent-light'],
        label: t('theme.builder.accentLightColor'),
        description: t('theme.builder.purpose.accentLight'),
    },
    {
        color: tokens['--m3-error'],
        label: t('theme.builder.signalColor'),
        description: t('theme.builder.purpose.signal'),
    },
];

/** Name, then one line on what the colour is used for, then hex and contrast on the right (#1374). */
const ColorSummaryRow = ({ color, label, description }: { color: string; label: string; description: string }) => (
    <div className={styles.colorSummaryRow}>
        <span className={styles.colorSwatch} style={{ backgroundColor: color }} />
        <span className={styles.colorText}>
            <span className={styles.colorLabel}>{label}</span>
            <span className={styles.colorDescription}>{description}</span>
        </span>
        <span className={styles.colorValue}>
            <span className={styles.colorHex}>{color ? color.toUpperCase() : '–'}</span>
            <ContrastBadge color={color} />
        </span>
    </div>
);

const ThemeSummary = ({ seeds }: { seeds: TenantSeeds }) => {
    const { t } = useTranslation();
    const { tokens } = computeOrisoPalette(seeds);
    const rows = getThemeRows(tokens, t);

    return (
        <div className={styles.colorSummary}>
            {rows.map((row) => (
                <ColorSummaryRow {...row} key={row.label} />
            ))}
            <ContrastNotice colors={rows.map(({ label, color }) => ({ name: label, color }))} />
        </div>
    );
};

const ThemeBuilderForm = ({
    form,
    storedSeeds,
    locks,
    editing,
    saveRejected = false,
    platformGreyWarmth,
    ownGreyWarmth,
}: ThemeBuilderFormProps) => {
    const { t } = useTranslation();
    const accentDark = Form.useWatch(['theming', 'primaryColor'], form);
    const accentLight = Form.useWatch(['theming', 'accent'], form);
    const signal = Form.useWatch(['theming', 'signal'], form);
    const greyWarmth = Form.useWatch(GREY_WARMTH_FIELD, form);
    const draftSeeds: TenantSeeds = {
        accentDark: accentDark ?? getAccentDark(storedSeeds),
        accentLight: accentLight ?? getAccentLight(storedSeeds),
        signal: signal ?? getSignal(storedSeeds),
    };
    const tooPale = seedIsTooPale(draftSeeds);
    const signalTooClose = seedSignalTooClose(draftSeeds);
    const unusableSeedMessage = t('theme.builder.seedUnusable');

    if (!editing) {
        return <ThemeSummary seeds={storedSeeds} />;
    }

    return (
        <>
            <div className={styles.colorEditor}>
                <MuiColorField
                    className={classNames(styles.colorField, styles.colorFieldWithPresets)}
                    labelKey="theme.builder.accentDarkColor"
                    descriptionKey="theme.builder.purpose.accentDark"
                    showContrast
                    name={['theming', 'primaryColor']}
                    required
                    disabled={locks.accentDark}
                    rules={[
                        {
                            validator: async (_, value) => {
                                if (value && brandSeedCannotYieldPalette(value)) {
                                    return Promise.reject(new Error(unusableSeedMessage));
                                }
                                return Promise.resolve();
                            },
                        },
                    ]}
                />
                <ColorPresets
                    value={accentDark ?? getAccentDark(storedSeeds)}
                    disabled={locks.accentDark}
                    onChange={(hex) =>
                        // A preset is always usable, so it also clears an error left by an earlier own colour.
                        form.setFields([{ name: ['theming', 'primaryColor'], value: hex, errors: [] }])
                    }
                />
                <MuiColorField
                    className={styles.colorField}
                    labelKey="theme.builder.accentLightColor"
                    descriptionKey="theme.builder.purpose.accentLight"
                    showContrast
                    name={['theming', 'accent']}
                    disabled={locks.accentLight}
                />
                <MuiColorField
                    className={styles.colorField}
                    labelKey="theme.builder.signalColor"
                    descriptionKey="theme.builder.purpose.signal"
                    showContrast
                    name={['theming', 'signal']}
                    disabled={locks.signal}
                />
                <GreyWarmthField
                    form={form}
                    value={draftGreyWarmth(greyWarmth, storedSeeds)}
                    disabled={Boolean(locks.greyWarmth)}
                    platformGreyWarmth={platformGreyWarmth}
                    ownGreyWarmth={ownGreyWarmth}
                />
            </div>
            <ContrastNotice
                colors={[
                    { name: t('theme.builder.accentDarkColor'), color: draftSeeds.accentDark },
                    { name: t('theme.builder.accentLightColor'), color: draftSeeds.accentLight },
                    { name: t('theme.builder.signalColor'), color: draftSeeds.signal },
                ]}
            />
            {saveRejected && tooPale && (
                <HintText tone="error" role="alert" className={styles.tooPaleAlert}>
                    {unusableSeedMessage}
                </HintText>
            )}
            {tooPale && !saveRejected && (
                <HintText className={styles.tooPaleAlert}>{t('theme.builder.tooPale')}</HintText>
            )}
            {signalTooClose && <HintText className={styles.tooPaleAlert}>{t('theme.builder.signalTooClose')}</HintText>}
        </>
    );
};

const PhoneThemePreview = ({
    labelKey,
    mockLabelKey,
    seeds,
}: {
    labelKey: string;
    mockLabelKey: string;
    seeds: TenantSeeds;
}) => {
    const { t } = useTranslation();
    const captionId = useId();
    const descriptionId = useId();
    // Nothing to show before there is a full dark accent: the palette would fall back to Caritas red.
    const hasAccentDark = Boolean(normalizeHexColor(getAccentDark(seeds)));

    // A picture, not a page (product owner, 11 Dec): no iframe, no app URL. Screen readers get the
    // caption as name and one sentence as description; the fake chat inside is hidden and inert.
    return (
        <figure className={styles.phonePreview} aria-labelledby={captionId} aria-describedby={descriptionId}>
            <figcaption id={captionId} className={styles.phonePreviewLabel}>
                {t(labelKey)}
            </figcaption>
            <span id={descriptionId} hidden>
                {t(mockLabelKey)}
            </span>
            <div className={styles.phoneFrame}>
                <div className={styles.phoneScreen}>
                    {hasAccentDark ? (
                        <ThemePreviewMock seeds={seeds} />
                    ) : (
                        <div className={styles.screenEmpty}>{t('theme.builder.preview.empty')}</div>
                    )}
                </div>
                <img className={styles.phoneFrameImage} src={iphoneFrame} alt="" aria-hidden="true" />
            </div>
        </figure>
    );
};

export const ThemeEditorModal = ({
    open,
    initialValues,
    storedSeeds,
    locks,
    platformGreyWarmth,
    ownGreyWarmth,
    onCancel,
    onSubmit,
    saving = false,
}: ThemeEditorModalProps) => {
    const { t } = useTranslation();
    const [form] = Form.useForm();
    const [saveRejected, setSaveRejected] = useState(false);
    const previewScrollerRef = useRef<HTMLDivElement>(null);
    const [previewScrollState, setPreviewScrollState] = useState({
        canScrollBackward: false,
        canScrollForward: false,
    });
    const accentDark = Form.useWatch(['theming', 'primaryColor'], form);
    const accentLight = Form.useWatch(['theming', 'accent'], form);
    const signal = Form.useWatch(['theming', 'signal'], form);
    const greyWarmth = Form.useWatch(GREY_WARMTH_FIELD, form);
    const draftSeeds: TenantSeeds = {
        accentDark: accentDark ?? getAccentDark(storedSeeds),
        accentLight: accentLight ?? getAccentLight(storedSeeds),
        signal: signal ?? getSignal(storedSeeds),
        greyWarmth: draftGreyWarmth(greyWarmth, storedSeeds),
    };

    const previewSeeds = useSettledPreviewSeeds(draftSeeds);

    // Load the stored colours when the dialog opens, not on every parent render: the parent builds
    // `initialValues` anew each time, and a background refetch must not wipe the admin's draft.
    const wasOpen = useRef(false);
    useEffect(() => {
        if (open && !wasOpen.current) {
            form.setFieldsValue(initialValues);
            setSaveRejected(false);
        }
        wasOpen.current = open;
    }, [form, initialValues, open]);

    const handleFinish = (values: { theming?: { primaryColor?: string; accent?: string } }) => {
        if (brandSeedCannotYieldPalette(values.theming?.primaryColor)) {
            setSaveRejected(true);
            form.setFields([
                {
                    name: ['theming', 'primaryColor'],
                    errors: [t('theme.builder.seedUnusable')],
                },
            ]);
            return;
        }

        setSaveRejected(false);
        onSubmit(values);
    };

    const handleFinishFailed = () => {
        if (brandSeedCannotYieldPalette(form.getFieldValue(['theming', 'primaryColor']))) {
            setSaveRejected(true);
        }
    };

    useEffect(() => {
        if (!brandSeedCannotYieldPalette(accentDark)) {
            setSaveRejected(false);
        }
    }, [accentDark]);

    const updatePreviewScrollState = useCallback(() => {
        const previewScroller = previewScrollerRef.current;

        if (!previewScroller) {
            return;
        }

        const maxScrollLeft = previewScroller.scrollWidth - previewScroller.clientWidth;
        setPreviewScrollState({
            canScrollBackward: previewScroller.scrollLeft > SCROLL_EPSILON,
            canScrollForward: previewScroller.scrollLeft < maxScrollLeft - SCROLL_EPSILON,
        });
    }, []);

    const scrollPreview = (direction: -1 | 1) => {
        const previewScroller = previewScrollerRef.current;

        if (!previewScroller) {
            return;
        }

        previewScroller.scrollBy({
            left: direction * Math.min(previewScroller.clientWidth * 0.82, 520),
            behavior: 'smooth',
        });
    };

    useEffect(() => {
        let previewScroller: HTMLDivElement | null = null;
        let frameId: number | undefined;
        let timeoutId: number | undefined;
        let intervalId: number | undefined;
        let resizeObserver: ResizeObserver | undefined;

        if (!open) {
            return undefined;
        }

        const bindPreviewScroller = () => {
            previewScroller = previewScrollerRef.current;

            if (!previewScroller) {
                frameId = window.requestAnimationFrame(bindPreviewScroller);
                return;
            }

            updatePreviewScrollState();
            timeoutId = window.setTimeout(updatePreviewScrollState, 0);
            intervalId = window.setInterval(updatePreviewScrollState, 250);
            resizeObserver =
                typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updatePreviewScrollState) : undefined;

            resizeObserver?.observe(previewScroller);
            previewScroller.addEventListener('scroll', updatePreviewScrollState, { passive: true });
            window.addEventListener('resize', updatePreviewScrollState);
        };

        bindPreviewScroller();

        return () => {
            if (frameId) {
                window.cancelAnimationFrame(frameId);
            }

            if (timeoutId) {
                window.clearTimeout(timeoutId);
            }

            if (intervalId) {
                window.clearInterval(intervalId);
            }

            resizeObserver?.disconnect();

            if (previewScroller) {
                previewScroller.removeEventListener('scroll', updatePreviewScrollState);
            }

            window.removeEventListener('resize', updatePreviewScrollState);
        };
    }, [open, updatePreviewScrollState]);

    return (
        <Modal
            open={open}
            icon={<PaletteOutlinedIcon />}
            titleKey="settings.colors"
            descriptionKey="settings.colors.howto"
            descriptionFullWidth
            cancelLabelKey="card.edit.cancel"
            okLabelKey="card.edit.save"
            onConfirm={() => form.submit()}
            confirmLoading={saving}
            onClose={onCancel}
            // A stray click beside the wide sheet must not throw away edited colours; Abbrechen, X and
            // Escape still close it.
            maskClosable={false}
            width={1080}
            scrollableBody
            wrapperTestId="theme-editor-dialog"
        >
            <Form
                validateTrigger={['onSubmit', 'onChange']}
                labelAlign="left"
                labelWrap
                layout="vertical"
                form={form}
                size="large"
                initialValues={initialValues}
                onFinish={handleFinish}
                onFinishFailed={handleFinishFailed}
            >
                <div className={styles.themeEditorShell}>
                    <div className={styles.themeEditorPanel} inert={saving}>
                        <ThemeBuilderForm
                            form={form}
                            storedSeeds={storedSeeds}
                            locks={locks}
                            editing
                            saveRejected={saveRejected}
                            platformGreyWarmth={platformGreyWarmth}
                            ownGreyWarmth={ownGreyWarmth}
                        />
                    </div>
                    <div className={styles.themePreviewRegion}>
                        {/* Focusable scroll region: keyboard users must reach the panel
                            to pan between phones when it still overflows (axe:
                            scrollable-region-focusable). */}
                        {/* eslint-disable jsx-a11y/no-noninteractive-tabindex */}
                        <section
                            className={styles.themePreviewPanel}
                            ref={previewScrollerRef}
                            tabIndex={0}
                            aria-label={t('settings.colors')}
                        >
                            <PhoneThemePreview
                                labelKey="theme.builder.preview.current"
                                mockLabelKey="theme.builder.preview.mockCurrent"
                                seeds={storedSeeds}
                            />
                            <PhoneThemePreview
                                labelKey="theme.builder.preview.new"
                                mockLabelKey="theme.builder.preview.mockNew"
                                seeds={previewSeeds}
                            />
                        </section>
                        {/* eslint-enable jsx-a11y/no-noninteractive-tabindex */}
                        {/* Only while the phones overflow: two disabled arrows on top of
                            phones that already fit read as broken controls. */}
                        {(previewScrollState.canScrollBackward || previewScrollState.canScrollForward) && (
                            <SideScrollerFooter
                                className={styles.themePreviewScrollerFooter}
                                ariaLabel={t('theme.builder.preview.scroll')}
                                previousLabel={t('theme.builder.preview.previous')}
                                nextLabel={t('theme.builder.preview.next')}
                                canScrollBackward={previewScrollState.canScrollBackward}
                                canScrollForward={previewScrollState.canScrollForward}
                                onScrollBackward={() => scrollPreview(-1)}
                                onScrollForward={() => scrollPreview(1)}
                            />
                        )}
                    </div>
                </div>
            </Form>
        </Modal>
    );
};

export const ThemeBuilder = ({ tenantId, readOnly = false }: ThemeBuilderProps) => {
    const { t } = useTranslation();
    // The editor belongs to the tenant it was opened for. If the route moves to another tenant while it is
    // open (browser back), it counts as closed, so a draft can never be saved to the wrong tenant (review on
    // Admin#1764). The modal is mounted only while open, so reopening starts from the new tenant's colours.
    const [editorTenantId, setEditorTenantId] = useState<string | null>(null);
    // A tenant change also forgets the open editor, so coming back (browser back) does not reopen it by itself.
    const [renderedTenantId, setRenderedTenantId] = useState(tenantId);
    if (renderedTenantId !== tenantId) {
        setRenderedTenantId(tenantId);
        setEditorTenantId(null);
    }
    const editorOpen = editorTenantId === tenantId;
    const setEditorOpen = (open: boolean) => setEditorTenantId(open ? tenantId : null);
    const { settings } = useAppConfigContext();
    const { data, isLoading, mutate, isPending } = useTenantAppearanceFormData(tenantId);
    const { data: inheritedData, isLoading: inheritedLoading } = usePublicTenantData();
    // Grautonwärme needs the raw stored value (null = follows the platform) and the platform's own
    // value; the current domain's tenant above may be another Träger.
    const {
        data: ownData,
        isLoading: ownLoading,
        refetch: refetchOwn,
    } = useTenantAppearanceFormData(tenantId, { ownOverrides: true });
    const { data: platformBranding, isLoading: platformLoading } = usePublicPlatformBranding();

    const locks = {
        accentDark:
            readOnly ||
            isReadOnlySetting(settings.serverSettingsMeta, [
                'primaryColor',
                'theming.primaryColor',
                'tenantPrimaryColor',
                'tenantThemingPrimaryColor',
                'brandingPrimaryColor',
            ]),
        accentLight:
            readOnly ||
            isReadOnlySetting(settings.serverSettingsMeta, ['accent', 'theming.accent', 'brandingAccentColor']),
        signal:
            readOnly ||
            isReadOnlySetting(settings.serverSettingsMeta, ['signal', 'theming.signal', 'brandingSignalColor']),
        // TenantService AppearanceLockedFields names it `theming.greyWarmth`.
        greyWarmth: readOnly || isReadOnlySetting(settings.serverSettingsMeta, ['greyWarmth', 'theming.greyWarmth']),
    };
    const storedSeeds = readSeeds(data?.theming);
    const inheritedSeeds = readSeeds(inheritedData?.theming);
    const effectiveAccentDark = getAccentDark(storedSeeds) || getAccentDark(inheritedSeeds);
    const effectiveAccentLight = getAccentLight(storedSeeds) || getAccentLight(inheritedSeeds);
    const effectiveSignal = getSignal(storedSeeds) || getSignal(inheritedSeeds);
    // Only null inherits: 0 is a deliberate neutral choice.
    const storedOwnGreyWarmth = ownData ? readSeeds(ownData.theming).greyWarmth ?? null : undefined;
    const platformValue = platformBranding ? readSeeds(platformBranding.theming).greyWarmth : undefined;
    const effectiveGreyWarmth =
        storedOwnGreyWarmth === undefined
            ? storedSeeds.greyWarmth ?? platformValue
            : storedOwnGreyWarmth ?? platformValue;
    // The platform tenant follows nobody: no reset and no "Folgt der Plattform" there.
    const isPlatformTenant = tenantId === PLATFORM_TENANT_ID;
    const platformGreyWarmth = isPlatformTenant ? undefined : platformValue;
    const ownGreyWarmth = isPlatformTenant ? undefined : storedOwnGreyWarmth;
    const effectiveSeeds: TenantSeeds = {
        accentDark: effectiveAccentDark,
        accentLight: effectiveAccentLight,
        signal: effectiveSignal,
        greyWarmth: effectiveGreyWarmth,
        primary: effectiveAccentDark,
        accent: effectiveAccentLight,
    };
    const { tokens } = computeOrisoPalette(effectiveSeeds);
    const initialValues = {
        theming: {
            primaryColor: effectiveAccentDark ?? tokens['--oriso-app-accent-dark'],
            accent: effectiveAccentLight ?? tokens['--oriso-app-accent-light'],
            signal: effectiveSignal ?? tokens['--m3-error'],
            greyWarmth: effectiveGreyWarmth ?? null,
        },
    };
    // The warmth the dialog opened with: the form loads only then, so a refetch while it is open
    // must not change what counts as "untouched".
    const openedGreyWarmth = useRef<number | null>(null);
    const openEditor = () => {
        openedGreyWarmth.current = initialValues.theming.greyWarmth;
        setEditorOpen(true);
    };
    const onSubmit = (values) => {
        // The dialog stays open until the save is confirmed, so a second press must not send again.
        if (isPending) return;
        const submittedGreyWarmth = values.theming?.greyWarmth;
        // Only a moved slider or a reset is sent: an untouched inherited value sent back would count
        // as a change of a locked field, and an unset 0 would become a choice.
        const sendGreyWarmth = isGreyWarmth(submittedGreyWarmth) && submittedGreyWarmth !== openedGreyWarmth.current;
        mutate(
            {
                theming: buildSeedUpdate({
                    // A locked colour cannot change here, and sending its inherited or default value
                    // back could pin it or count as a change of a locked field.
                    accentDark: locks.accentDark ? undefined : values.theming?.primaryColor,
                    accentLight: locks.accentLight ? undefined : values.theming?.accent,
                    signal: locks.signal ? undefined : values.theming?.signal,
                    greyWarmth: sendGreyWarmth ? submittedGreyWarmth : undefined,
                }),
            },
            {
                // A reset is stored as null ("follows the platform"), not as the number sent, which
                // is what the cache now holds: read the stored value again.
                // Only now: a failed save keeps the dialog and the draft on screen.
                onSuccess: () => {
                    // The route may have moved on: close only the editor that sent this save.
                    setEditorTenantId((current) => (current === tenantId ? null : current));
                    if (sendGreyWarmth) {
                        refetchOwn?.();
                    }
                },
            },
        );
    };
    const canEdit = !(locks.accentDark && locks.accentLight && locks.signal && locks.greyWarmth);

    return (
        <>
            <CardEditable
                key={`theme-builder-${effectiveAccentDark}-${effectiveAccentLight}-${effectiveSignal}-${effectiveGreyWarmth}-${locks.accentDark}-${locks.accentLight}-${locks.signal}-${locks.greyWarmth}`}
                allowEdit={canEdit}
                readOnlyAccess={readOnly}
                // The inherited Träger colours decide the editor's start values: no editing before
                // they are loaded (review on Admin#1764).
                isLoading={isLoading || inheritedLoading || ownLoading || platformLoading}
                titleKey="settings.colors"
                subTitle={t<string>('settings.colors.howto')}
                onEdit={openEditor}
                onSave={() => undefined}
                variant="dialog"
                editButtonPlacement="footer"
                headerIcon={<PaletteOutlinedIcon />}
                help={coloursHelp}
            >
                <ThemeSummary seeds={effectiveSeeds} />
            </CardEditable>
            {/* Mounted only while open: every opening starts from the stored colours, and the shared
                Modal hands focus back to Bearbeiten when it unmounts. */}
            {canEdit && editorOpen && (
                <ThemeEditorModal
                    open
                    initialValues={initialValues}
                    storedSeeds={effectiveSeeds}
                    locks={locks}
                    platformGreyWarmth={platformGreyWarmth}
                    ownGreyWarmth={ownGreyWarmth}
                    onCancel={() => setEditorOpen(false)}
                    onSubmit={onSubmit}
                    saving={isPending}
                />
            )}
        </>
    );
};
