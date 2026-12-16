import LockIcon from '@mui/icons-material/Lock';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import { useEffect, useRef, type ComponentType, type SVGProps } from 'react';
import { useTranslation } from 'react-i18next';
import { prefersReducedMotion, revealTile } from '../../../../AdminSearch/tileTarget';
import { ReactComponent as LockOpenRightFilledIcon } from '../../../../../resources/img/svg/oriso/lock_open_right_filled_20px.svg';
import type { ChatTypeCardKey } from '../types';
import styles from './styles.module.scss';

export type PermissionsIntroCard = {
    key: ChatTypeCardKey;
    /** The name the conversation type carries here. */
    name: string;
    /** The icon of its tile, so the overview and the tile below look alike. */
    Icon: ComponentType<SVGProps<SVGSVGElement>>;
    /** The tile's `data-search-tile` key: choosing the card scrolls to that tile. */
    tileKey: string;
};

export type PermissionsIntroProps = {
    /** The conversation types shown on this page, in the order of their tiles. */
    cards: PermissionsIntroCard[];
};

/**
 * ORISO-Admin#1558: the page's own explanation, on the page background (it is not a tile).
 * One overview card per conversation type, with the icon of its tile and what it is meant for; choosing
 * a card scrolls to that tile and moves the keyboard focus there. A legend under the cards explains the two lock icons used in the tiles.
 */
export const PermissionsIntro = ({ cards }: PermissionsIntroProps) => {
    const { t } = useTranslation();
    // A reveal may wait for its tile; a new choice or leaving the page stops the previous one.
    const cancelReveal = useRef<(() => void) | undefined>(undefined);
    useEffect(() => () => cancelReveal.current?.(), []);
    const reveal = (tileKey: string) => {
        cancelReveal.current?.();
        // A jump within the page: the keyboard follows, so Tab continues in the chosen tile.
        cancelReveal.current = revealTile(tileKey, { reducedMotion: prefersReducedMotion(), focus: true });
    };
    return (
        <section
            className={styles.intro}
            data-testid="permissions-intro"
            aria-label={t('tenants.permissions.intro.label')}
        >
            <p className={styles.lead}>{t('tenants.permissions.intro.lead')}</p>
            <ul className={styles.types}>
                {cards.map(({ key, name, Icon, tileKey }) => (
                    <li key={key} className={styles.typeItem}>
                        <button type="button" className={styles.type} onClick={() => reveal(tileKey)}>
                            <span className={styles.typeIcon} aria-hidden>
                                <Icon width={24} height={24} />
                            </span>
                            <span className={styles.typeText}>
                                <span className={styles.typeName}>{name}</span>
                                <span className={styles.typePurpose}>
                                    {t(`tenants.permissions.intro.purpose.${key}`)}
                                </span>
                            </span>
                            <ArrowDownwardIcon className={styles.typeJump} aria-hidden />
                        </button>
                    </li>
                ))}
            </ul>
            <dl className={styles.legend}>
                <div className={styles.legendItem}>
                    <dt>
                        <LockOpenRightFilledIcon aria-hidden className={styles.legendIcon} />
                        {t('tenants.permissions.policy.suggestion')}
                    </dt>
                    <dd>{t('tenants.permissions.intro.legend.adjustable')}</dd>
                </div>
                <div className={styles.legendItem}>
                    <dt>
                        <LockIcon aria-hidden className={styles.legendIcon} />
                        {t('tenants.permissions.policy.enforced')}
                    </dt>
                    <dd>{t('tenants.permissions.intro.legend.enforced')}</dd>
                </div>
            </dl>
        </section>
    );
};
