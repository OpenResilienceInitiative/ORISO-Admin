import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { M3Checkbox } from '../../../../../components/M3Checkbox';
import styles from './styles.module.scss';

interface ForceDeletionProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
}

/** Asked only after the UserService refused, because the counsellor still has active consultations. */
export const ForceDeletion = ({ checked, onChange }: ForceDeletionProps) => {
    const { t } = useTranslation();
    const id = useId();
    const label = t('counselor.modal.text.delete.error.hasSessions');
    return (
        <div className={styles.force}>
            <M3Checkbox id={id} checked={checked} label={label} onChange={onChange} />
            <label htmlFor={id}>{label}</label>
        </div>
    );
};
