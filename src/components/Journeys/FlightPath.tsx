import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import AirplaneTicketOutlined from '@mui/icons-material/AirplaneTicketOutlined';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import { JOURNEY_PHASES, isComingSoon, type JourneyPhase } from './journey';
import { ComingSoon } from './ComingSoon';
import { PhaseIcon } from './PhaseIcon';
import styles from './styles.module.scss';

interface FlightPathProps {
    /** Phases this conversation type has; the others are drawn faded. */
    available: readonly JourneyPhase[];
    /** Whether this conversation type has a screen after the registration (boarding). */
    boarding: boolean;
    /** With a short caption under each stop: what happens there. */
    captions?: boolean;
}

/**
 * What a journey is, drawn as a flight: the origin it starts from, then take-off, boarding, in the
 * air and landing. Read as one sentence by screen readers.
 */
export const FlightPath = ({ available, boarding, captions = false }: FlightPathProps) => {
    const { t } = useTranslation();
    return (
        <ol
            className={classNames(styles.flightPath, { [styles.flightPathCaptions]: captions })}
            aria-label={t('journeys.path.label')}
        >
            <li className={styles.flightStop}>
                <span className={styles.flightIcon} aria-hidden>
                    <PlaceOutlined />
                </span>
                <span className={styles.flightName}>{t('journeys.destinations.name')}</span>
                {captions && <span className={styles.flightCaption}>{t('journeys.path.destinations')}</span>}
            </li>
            {JOURNEY_PHASES.map((phase) => {
                const off = !available.includes(phase);
                return (
                    <Fragment key={phase}>
                        <li className={classNames(styles.flightStop, { [styles.flightStopOff]: off })}>
                            <span className={styles.flightIcon} aria-hidden>
                                <PhaseIcon phase={phase} />
                            </span>
                            <span className={styles.flightName}>{t(`journeys.phase.${phase}`)}</span>
                            {!off && isComingSoon(phase) && <ComingSoon />}
                            {captions && (
                                <span className={styles.flightCaption}>
                                    {off ? t('journeys.phase.notForGroups') : t(`journeys.path.${phase}`)}
                                </span>
                            )}
                            {off && !captions && (
                                <span className={styles.srOnly}>{t('journeys.phase.notForGroups')}</span>
                            )}
                        </li>
                        {phase === 'departure' && (
                            <li className={classNames(styles.flightStop, { [styles.flightStopOff]: !boarding })}>
                                <span className={styles.flightIcon} aria-hidden>
                                    <AirplaneTicketOutlined />
                                </span>
                                <span className={styles.flightName}>{t('journeys.boarding.name')}</span>
                                {captions && (
                                    <span className={styles.flightCaption}>
                                        {boarding ? t('journeys.path.boarding') : t('journeys.boarding.off')}
                                    </span>
                                )}
                                {!boarding && !captions && (
                                    <span className={styles.srOnly}>{t('journeys.boarding.off')}</span>
                                )}
                            </li>
                        )}
                    </Fragment>
                );
            })}
        </ol>
    );
};
