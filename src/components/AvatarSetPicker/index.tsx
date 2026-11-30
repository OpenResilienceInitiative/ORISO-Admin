import FaceOutlinedIcon from '@mui/icons-material/FaceOutlined';
import { useTranslation } from 'react-i18next';
import { Card } from '../Card';
import { PillGroup } from '../PillGroup';
import {
    AVATAR_AUDIENCES,
    AVATAR_SETS_BY_AUDIENCE,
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
}

const PreviewTile = ({ item, audience }: { item: AvatarPreviewItem; audience: AvatarAudience }) => (
    <li
        className={audience === 'counsellors' ? styles.counsellorTile : styles.askerTile}
        data-testid="avatar-set-preview-tile"
    >
        {'Icon' in item ? <item.Icon aria-hidden="true" focusable="false" /> : item.initials}
    </li>
);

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
                {preview.length > 0 ? (
                    <ul className={styles.previewGrid} aria-label={t(`avatarSets.set.${value}`)}>
                        {preview.map((item) => (
                            <PreviewTile key={item.id} item={item} audience={audience} />
                        ))}
                    </ul>
                ) : (
                    <p className={styles.pending} role="note">
                        {t('avatarSets.artworkPending')}
                    </p>
                )}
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
 * Presentational only: saving lands with checkpoint 4 (platform) and 7 (Träger).
 */
export const AvatarSetPicker = ({ value, current, onChange, readOnly = false }: AvatarSetPickerProps) => {
    const { t } = useTranslation();

    return (
        <Card
            titleKey="avatarSets.title"
            subTitleKey="avatarSets.subtitle"
            headerIcon={<FaceOutlinedIcon />}
            dataTestId="avatar-set-picker"
        >
            <div className={styles.rows}>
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
                {readOnly && <p className={styles.rowHint}>{t('avatarSets.readOnlyHint')}</p>}
            </div>
        </Card>
    );
};
