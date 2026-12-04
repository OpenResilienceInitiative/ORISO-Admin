import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import { useId, type ReactNode } from 'react';
import { M3Button } from '../../../../M3Button';
import permissionStyles from '../styles.module.scss';
import styles from './styles.module.scss';

export type SideChatBoxProps = {
    icon: ReactNode;
    title: string;
    testId: string;
    /** Scroll target of the admin search; the same key as the registry entry's `titleKey`. */
    searchTile: string;
    /** The explanation button of this side chat. */
    help?: ReactNode;
    /** "Aktiviert" with its "Anpassbar"/"Vorgabe". */
    master: ReactNode;
    description: string;
    configureLabel: string;
    /** Why "Konfigurieren" is not available yet; shown while the side chat is off. */
    configureNeedsMaster: string;
    masterOn: boolean;
    onConfigure: () => void;
    /** Dialogs of this side chat (configure, data-protection question). */
    children?: ReactNode;
};

/**
 * One side chat of the Mail-Beratung tile (ORISO-Admin#1561, Frank 2026-11-27): a small box with a
 * dashed frame, its icon and name as a header, the switch, one sentence and a visible "Konfigurieren"
 * that opens the dialog with everything the side chat offers.
 */
export const SideChatBox = ({
    icon,
    title,
    testId,
    searchTile,
    help,
    master,
    description,
    configureLabel,
    configureNeedsMaster,
    masterOn,
    onConfigure,
    children,
}: SideChatBoxProps) => {
    const headingId = useId();
    return (
        <section className={styles.box} aria-labelledby={headingId} data-testid={testId} data-search-tile={searchTile}>
            <h4 className={styles.boxHeader}>
                <span className={styles.boxIcon} aria-hidden>
                    {icon}
                </span>
                <span id={headingId}>{title}</span>
                {help && <span className={styles.boxHelp}>{help}</span>}
            </h4>
            <div className={permissionStyles.masterRow}>{master}</div>
            <p className={styles.description}>{description}</p>
            <div className={styles.actions}>
                <M3Button variant="outlined" icon={<SettingsOutlinedIcon />} disabled={!masterOn} onClick={onConfigure}>
                    {configureLabel}
                </M3Button>
                {!masterOn && <span className={permissionStyles.cardDescriptionSecondary}>{configureNeedsMaster}</span>}
            </div>
            {children}
        </section>
    );
};
