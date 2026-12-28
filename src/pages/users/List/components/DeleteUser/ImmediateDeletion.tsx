import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FETCH_ERRORS, X_REASON } from '../../../../../api/fetchData';
import { FloatingLabelSelect } from '../../../../../components/FloatingLabelSelect';
import { HintText } from '../../../../../components/HintText';
import { Modal } from '../../../../../components/Modal';
import { snackbar } from '../../../../../components/Snackbar';
import { useDeleteConsultantNow } from '../../../../../hooks/useConsultantDeletion';
import type { CircleDecision, ConsultantDeletionPreview, OwnedCircle } from '../../../../../types/ConsultantDeletion';
import type { StaffCircleRule } from '../../../../../types/DeletionSettings';
import { extractApiErrorReason } from '../../../../../utils/extractApiErrorMessage';
import { toIntlLocale } from '../../../../../utils/language';
import { ForceDeletion } from './ForceDeletion';
import styles from './styles.module.scss';

/** The option next to the colleagues' ids; no account has this id. */
const DELETE_CIRCLE = 'DELETE_CIRCLE';

/** The circles, the colleagues or the platform setting changed: the dialog shows them anew. */
const OUTDATED_REASONS: string[] = [
    X_REASON.CIRCLE_DECISION_REQUIRED,
    X_REASON.CIRCLE_TAKEOVER_REQUIRED,
    X_REASON.CIRCLE_NEW_OWNER_NOT_ELIGIBLE,
];

/** Too much to read in a passing message: these stay in the dialog until the admin acts. */
const DPA_REASONS: string[] = [X_REASON.DPA_NEW_COUNSELLING_NOT_ALLOWED, X_REASON.DPA_POLICY_UNAVAILABLE];
const DPA_KEY = 'counselor.delete.circles.error';
const NO_ANSWER_KEY = 'counselor.delete.now.noAnswer';

/** The UserService sends UTC without a zone. */
const formatUtc = (value: string, language: string, timeStyle?: 'short') => {
    const date = new Date(/(?:Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(toIntlLocale(language), { dateStyle: 'long', timeStyle }).format(date);
};

/**
 * What happens to a circle: the admin's choice while the current preview still allows it, else the
 * proposal. Undefined when nobody can take the circle over: then the admin has to say so
 * deliberately (or may not, where the platform requires a takeover).
 */
const choiceFor = (circle: OwnedCircle, rule: StaffCircleRule, picked?: string) => {
    if (rule === 'ALWAYS_DELETE') return DELETE_CIRCLE;
    const allowed = (choice?: string | null) =>
        choice === DELETE_CIRCLE
            ? rule === 'TAKEOVER_PROPOSED'
            : circle.newOwners.some((candidate) => candidate.id === choice);
    if (allowed(picked)) return picked;
    return allowed(circle.proposedNewOwnerId) ? circle.proposedNewOwnerId ?? undefined : undefined;
};

interface CircleRowProps {
    circle: OwnedCircle;
    rule: StaffCircleRule;
    choice?: string;
    disabled: boolean;
    onChoose: (choice: string) => void;
}

const CircleRow = ({ circle, rule, choice, disabled, onChoose }: CircleRowProps) => {
    const { t, i18n } = useTranslation();
    const headingId = useId();
    const isTeamChat = circle.kind === 'TEAM_CHAT';
    const deleteKey = `counselor.delete.circles.${isTeamChat ? 'deleteTeamChat' : 'delete'}`;
    let date: string | undefined;
    if (circle.nextDate) {
        date = t('counselor.delete.circles.nextDate', { date: formatUtc(circle.nextDate, i18n.language, 'short') });
    } else if (!isTeamChat) {
        date = t('counselor.delete.circles.noDate');
    }
    const options = [
        ...circle.newOwners.map((candidate) => ({
            value: candidate.id,
            label: `${candidate.firstName} ${candidate.lastName}`.trim(),
        })),
        ...(rule === 'TAKEOVER_PROPOSED' ? [{ value: DELETE_CIRCLE, label: t(deleteKey) }] : []),
    ];
    let effect: string | undefined;
    if (choice === DELETE_CIRCLE) effect = t(`${deleteKey}Effect`);
    else if (choice) effect = t('counselor.delete.circles.takeOverEffect');

    return (
        <li>
            <fieldset aria-labelledby={headingId} className={styles.circle}>
                <strong id={headingId}>{circle.topic}</strong>
                <span className={styles.date}>
                    {t(`counselor.delete.circles.kind.${isTeamChat ? 'TEAM_CHAT' : 'CIRCLE'}`)}
                </span>
                {date && <span className={styles.date}>{date}</span>}
                {rule !== 'ALWAYS_DELETE' && circle.newOwners.length === 0 && (
                    <HintText>{t('counselor.delete.circles.nobody')}</HintText>
                )}
                {rule !== 'ALWAYS_DELETE' && options.length > 0 && (
                    <FloatingLabelSelect<string>
                        label={t('counselor.delete.circles.owner')}
                        options={options}
                        value={choice}
                        disabled={disabled}
                        error={choice === DELETE_CIRCLE}
                        supportingText={effect}
                        onChange={onChoose}
                    />
                )}
            </fieldset>
        </li>
    );
};

interface ImmediateDeletionProps {
    consultantId: string;
    /** Undefined until the circles are known: nothing can be deleted before that. */
    preview?: ConsultantDeletionPreview;
    /** The circles are being read, or read again after the UserService refused an outdated answer. */
    isLoading: boolean;
    onReload: () => void;
    onClose: () => void;
}

/**
 * Deletes a counsellor at once (ORISO-Frontend#2974). Every self-help circle and internal group chat
 * the person leads is named with what happens to it: a colleague of the same counselling centre
 * takes it over, or it goes with the account. The platform setting decides which of the two is offered.
 */
export const ImmediateDeletion = ({ consultantId, preview, isLoading, onReload, onClose }: ImmediateDeletionProps) => {
    const { t, i18n } = useTranslation();
    const { mutate, isPending } = useDeleteConsultantNow(consultantId);
    const [picked, setPicked] = useState<Record<number, string>>({});
    const [hasSessions, setHasSessions] = useState(false);
    const [lastConsultantOfAgency, setLastConsultantOfAgency] = useState(false);
    const [force, setForce] = useState(false);
    const [alertKey, setAlertKey] = useState<string>();
    // Synchronous single-flight: state alone lags a render behind a fast double click.
    const inFlight = useRef(false);

    const { rule = 'TAKEOVER_REQUIRED', circles = [] } = preview ?? {};
    const choices = circles.map((circle) => ({ circle, choice: choiceFor(circle, rule, picked[circle.id]) }));
    const undecided = choices.some(({ choice }) => choice === undefined);
    // The locked account outlives the confirmation until its archived circles are deleted.
    const keptUntil = preview && preview.archivedCircles > 0 ? preview.archivedUntil : undefined;
    const blocked = rule === 'TAKEOVER_REQUIRED' && circles.some((circle) => circle.newOwners.length === 0);

    const onError = async (error: Error | Response) => {
        if (!(error instanceof Response)) {
            // An ended session was reported by fetchData already.
            if (error.message === FETCH_ERRORS.UNAUTHORIZED) return;
            // Without an answer nobody knows whether the account is gone: say so and look again.
            setAlertKey(NO_ANSWER_KEY);
            onReload();
            return;
        }
        const reason = await extractApiErrorReason(error);
        if (reason === X_REASON.CONSULTANT_HAS_ACTIVE_OR_ARCHIVE_SESSIONS) {
            snackbar.error({ content: t('message.counselor.delete.error.hasSessions') });
            setHasSessions(true);
            return;
        }
        if (reason === X_REASON.CONSULTANT_IS_THE_LAST_OF_AGENCY_AND_AGENCY_IS_STILL_ACTIVE) {
            snackbar.error({ content: t('message.counselor.delete.error.lastConsultantOfAgency') });
            setLastConsultantOfAgency(true);
            return;
        }
        if (reason && DPA_REASONS.includes(reason)) {
            setAlertKey(`${DPA_KEY}.${reason}`);
            return;
        }
        snackbar.error({ content: t([`message.error.${reason}`, 'message.error.default']) });
        if (reason && OUTDATED_REASONS.includes(reason)) onReload();
    };

    const submit = () => {
        if (inFlight.current) return;
        const decisions = choices.flatMap(({ circle, choice }): CircleDecision[] => {
            if (choice === undefined) return [];
            return choice === DELETE_CIRCLE
                ? [{ circleId: circle.id, action: 'DELETE' }]
                : [{ circleId: circle.id, action: 'TAKE_OVER', newOwnerId: choice }];
        });
        inFlight.current = true;
        setAlertKey(undefined);
        mutate(
            { forceDeleteSessions: hasSessions && force, rule, circles: decisions },
            {
                onSuccess: () => {
                    snackbar.success({ content: t('message.counselor.delete.success'), duration: 3 });
                    onClose();
                },
                onError: (error) => {
                    inFlight.current = false;
                    onError(error);
                },
            },
        );
    };

    const okLabelKey = hasSessions ? 'forceDelete' : 'delete';

    return (
        <Modal
            titleKey="counselor.modal.headline.delete"
            icon={<DeleteOutlineOutlinedIcon />}
            closable={false}
            scrollableBody
            cancelLabelKey="btn.cancel.uppercase"
            // No valid delete exists for the last counsellor of an active counselling centre.
            okLabelKey={lastConsultantOfAgency ? undefined : okLabelKey}
            confirmDisabled={!preview || undecided || isLoading || (hasSessions && !force)}
            confirmLoading={isPending}
            // Closing would not stop the deletion, and its result would never be shown.
            closeDisabled={isPending}
            onConfirm={submit}
            onClose={onClose}
        >
            {!preview && isLoading && <output>{t('counselor.delete.now.loading')}</output>}
            {!preview && !isLoading && (
                <HintText
                    role="alert"
                    tone="error"
                    actions={[{ label: t('counselor.delete.now.retry'), onClick: onReload }]}
                >
                    {t('counselor.delete.now.failed')}
                </HintText>
            )}
            {preview && (
                <>
                    <p>{t(keptUntil ? 'counselor.delete.now.lockedText' : 'counselor.delete.now.text')}</p>
                    {keptUntil && (
                        <p>
                            {t('counselor.delete.now.archived', {
                                count: preview.archivedCircles,
                                date: formatUtc(keptUntil, i18n.language),
                            })}
                        </p>
                    )}
                    {circles.length > 0 && (
                        <>
                            <p>{t(`counselor.delete.circles.${rule}`)}</p>
                            <ul className={styles.circles} aria-label={t('counselor.delete.circles.title')}>
                                {choices.map(({ circle, choice }) => (
                                    <CircleRow
                                        key={circle.id}
                                        circle={circle}
                                        rule={rule}
                                        choice={choice}
                                        disabled={isPending || isLoading}
                                        onChoose={(next) => {
                                            setAlertKey(undefined);
                                            setPicked((prev) => ({ ...prev, [circle.id]: next }));
                                        }}
                                    />
                                ))}
                            </ul>
                            {blocked && <HintText tone="error">{t('counselor.delete.circles.blocked')}</HintText>}
                        </>
                    )}
                </>
            )}
            {alertKey && (
                <HintText role="alert" tone="error">
                    {t(alertKey)}
                </HintText>
            )}
            {hasSessions && !lastConsultantOfAgency && <ForceDeletion checked={force} onChange={setForce} />}
            {lastConsultantOfAgency && (
                <HintText tone="error">{t('counselor.modal.text.delete.error.lastConsultantOfAgency')}</HintText>
            )}
        </Modal>
    );
};
