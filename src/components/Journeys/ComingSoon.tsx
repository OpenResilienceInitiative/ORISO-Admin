import { useTranslation } from 'react-i18next';
import styles from './styles.module.scss';

export const ComingSoon = () => {
    const { t } = useTranslation();
    return <span className={styles.comingSoon}>{t('journeys.comingSoon.label')}</span>;
};
