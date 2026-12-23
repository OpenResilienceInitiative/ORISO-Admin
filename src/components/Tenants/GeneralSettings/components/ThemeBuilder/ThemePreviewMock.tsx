import { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { computeOrisoPalette } from '../../../../../utils/theme/orisoScheme';
import { TenantSeeds } from '../../../../../utils/themeSeeds';
import styles from './ThemePreviewMock.module.scss';

/**
 * The M3 roles the mock-up reads. Only these go on its root, so nothing of the Admin's own chrome
 * (dark scheme, personal contrast) shows through the picture of the app.
 */
const MOCK_TOKENS = [
    '--m3-primary',
    '--m3-on-primary',
    '--m3-primary-container',
    '--m3-on-primary-container',
    '--m3-error',
    '--m3-on-error',
    '--m3-surface',
    '--m3-surface-container-low',
    '--m3-surface-container',
    '--m3-surface-container-high',
    '--m3-on-surface',
    '--m3-on-surface-variant',
    '--m3-outline',
    '--m3-outline-variant',
] as const;

export const mockStyle = (seeds: TenantSeeds): CSSProperties => {
    const { tokens } = computeOrisoPalette(seeds);
    // SAFETY: every key is a CSS custom property name and every value a colour string, which React
    // sets on the element as-is; CSSProperties only lacks an index signature for custom properties.
    return Object.fromEntries(MOCK_TOKENS.map((name) => [name, tokens[name]])) as CSSProperties;
};

interface ThemePreviewMockProps {
    seeds: TenantSeeds;
}

/**
 * A static picture of the counselling chat in the given colours (product owner, 11 Dec: replaces the
 * framed /theme-demo page). App bar, one conversation, two messages, the message field with its send
 * button and an error chip: enough to see the dark accent, the light accent, the signal colour, the
 * surfaces and the text. Purely decorative: the phone around it carries the accessible name, the
 * fake controls are hidden from assistive technology and inert.
 */
export const ThemePreviewMock = ({ seeds }: ThemePreviewMockProps) => {
    const { t } = useTranslation();

    return (
        <div className={styles.mock} style={mockStyle(seeds)} data-testid="theme-preview-mock" aria-hidden="true" inert>
            <div className={styles.appBar}>
                <span className={styles.appBarAvatar} />
                <span className={styles.appBarTitle}>{t('theme.builder.preview.mock.title')}</span>
            </div>
            <div className={styles.conversation}>
                <span className={styles.conversationAvatar}>{t('theme.builder.preview.mock.initials')}</span>
                <span className={styles.conversationText}>
                    <span className={styles.conversationName}>{t('theme.builder.preview.mock.name')}</span>
                    <span className={styles.conversationLast}>{t('theme.builder.preview.mock.other')}</span>
                </span>
                <span className={styles.unreadBadge}>2</span>
            </div>
            <div className={styles.messages}>
                <p className={`${styles.bubble} ${styles.bubbleOther}`}>{t('theme.builder.preview.mock.other')}</p>
                <p className={`${styles.bubble} ${styles.bubbleOwn}`}>{t('theme.builder.preview.mock.own')}</p>
                <span className={styles.signalChip}>{t('theme.builder.preview.mock.signal')}</span>
            </div>
            <div className={styles.composer}>
                <span className={styles.textField}>{t('theme.builder.preview.mock.field')}</span>
                <span className={styles.primaryButton}>{t('theme.builder.preview.mock.send')}</span>
            </div>
        </div>
    );
};
