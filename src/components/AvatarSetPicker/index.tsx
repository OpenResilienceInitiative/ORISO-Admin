import type { CSSProperties, ReactNode } from 'react';
import FaceOutlinedIcon from '@mui/icons-material/FaceOutlined';
import { useTranslation } from 'react-i18next';
import { Card } from '../Card';
import { PillGroup } from '../PillGroup';
import {
    AVATAR_AUDIENCES,
    AVATAR_SETS_BY_AUDIENCE,
    askerPreviewColours,
    avatarPreviewColours,
    type AvatarAudience,
    type AvatarPreviewItem,
    type AvatarSetId,
    type AvatarSetSelection,
    previewFor,
} from './avatarSets';
import styles from './styles.module.scss';

export interface AvatarSetPickerProps {
    /** The sets selected in the picker right now. */
    value: AvatarSetSelection;
    /** The sets saved for this platform or Träger; the matching pill carries "aktuell". Omitted: nothing is marked. */
    current?: AvatarSetSelection;
    onChange?: (next: AvatarSetSelection) => void;
    /** A Träger admin without appearance editing rights sees the choice but cannot change it. */
    readOnly?: boolean;
    /** The card's action row, e.g. Abbrechen / Speichern while the choice differs from the saved one. */
    footer?: ReactNode;
    /**
     * The effective primary colour of this platform or Träger: the counsellor preview's fill, as in the app.
     * Unset, the default primary seed the installation ships with. Advice seekers keep their own palette.
     */
    primaryColor?: string | null;
    /** While the saved sets are unknown: still loading, or the read failed. Nothing is marked "aktuell" then. */
    status?: 'loading' | 'error';
}

const ASKER_COLOURS = askerPreviewColours();

const PreviewTile = ({
    item,
    audience,
    index,
}: {
    item: AvatarPreviewItem;
    audience: AvatarAudience;
    index: number;
}) => {
    // Advice seekers keep their per-pseudonym colours in the app; counsellors use the primary (CSS).
    const asker = audience === 'askers' ? ASKER_COLOURS[index % ASKER_COLOURS.length] : undefined;
    return (
        <li
            className={audience === 'counsellors' ? styles.counsellorTile : styles.askerTile}
            data-audience={audience}
            data-testid="avatar-set-preview-tile"
            style={asker && { backgroundColor: asker.fill, color: asker.ink }}
        >
            {'Icon' in item ? <item.Icon aria-hidden="true" focusable="false" /> : item.initials}
        </li>
    );
};

const AudienceRow = ({
    audience,
    value,
    current,
    onChange,
    readOnly,
}: {
    audience: AvatarAudience;
    value: AvatarSetId;
    current?: AvatarSetId;
    onChange: (next: AvatarSetId) => void;
    readOnly: boolean;
}) => {
    const { t } = useTranslation();
    const headingId = `avatar-set-${audience}-heading`;
    const options = AVATAR_SETS_BY_AUDIENCE[audience].map((setId) => {
        const label = t(`avatarSets.set.${setId}`);
        return {
            value: setId,
            label: setId === current ? t('avatarSets.currentLabel', { label }) : label,
        };
    });
    const preview = previewFor(value);

    return (
        <section className={styles.row} aria-labelledby={headingId}>
            <h3 id={headingId} className={styles.rowTitle}>
                {t(`avatarSets.audience.${audience}`)}
            </h3>
            <p className={styles.rowHint}>{t(`avatarSets.audienceHint.${audience}`)}</p>
            <PillGroup
                mode="single"
                options={options}
                value={[value]}
                disabled={readOnly}
                onChange={(next) => {
                    const picked = next[0];
                    if (picked) onChange(picked as AvatarSetId);
                }}
            />
            <div className={styles.preview}>
                <p className={styles.previewTitle}>
                    {t('avatarSets.previewTitle', { set: t(`avatarSets.set.${value}`) })}
                </p>
                <ul className={styles.previewGrid} aria-label={t(`avatarSets.set.${value}`)}>
                    {preview.map((item, index) => (
                        <PreviewTile key={item.id} item={item} audience={audience} index={index} />
                    ))}
                </ul>
                {audience === 'askers' && (
                    <p className={styles.sampleName}>
                        {t('avatarSets.sampleNameLabel')} <strong>{t(`avatarSets.sampleName.${value}`)}</strong>
                    </p>
                )}
            </div>
        </section>
    );
};

/**
 * Avatar-Sets (ORISO-Admin#1527, checkpoint 1): the admin chooses the picture
 * world for the avatars of advice seekers & guests and, separately, for
 * counsellors. Each row shows the same number of sample avatars for the
 * selected set, and the saved set is marked "aktuell".
 *
 * Presentational: the appearance tab's `AvatarSets` tile loads and saves the choice.
 */
export const AvatarSetPicker = ({
    value,
    current,
    onChange,
    readOnly = false,
    footer,
    primaryColor,
    status,
}: AvatarSetPickerProps) => {
    const { t } = useTranslation();
    const colours = avatarPreviewColours(primaryColor);
    // SAFETY: CSSProperties has no index signature for custom properties.
    const colourStyle = {
        '--avatar-preview-fill': colours.fill,
        '--avatar-preview-ink': colours.ink,
    } as CSSProperties;

    return (
        <Card
            titleKey="avatarSets.title"
            subTitleKey="avatarSets.subtitle"
            headerIcon={<FaceOutlinedIcon />}
            dataTestId="avatar-set-picker"
            footer={footer}
        >
            <div className={styles.rows} style={colourStyle} data-avatar-preview-fill={colours.fill}>
                {AVATAR_AUDIENCES.map((audience) => (
                    <AudienceRow
                        key={audience}
                        audience={audience}
                        value={value[audience]}
                        current={current?.[audience]}
                        readOnly={readOnly}
                        onChange={(setId) => onChange?.({ ...value, [audience]: setId })}
                    />
                ))}
                {status === 'loading' && (
                    <p className={styles.rowHint} role="status">
                        {t('avatarSets.loading')}
                    </p>
                )}
                {status === 'error' && (
                    <p className={styles.rowHint} role="alert">
                        {t('avatarSets.loadError')}
                    </p>
                )}
                {readOnly && !status && <p className={styles.rowHint}>{t('avatarSets.readOnlyHint')}</p>}
            </div>
        </Card>
    );
};
