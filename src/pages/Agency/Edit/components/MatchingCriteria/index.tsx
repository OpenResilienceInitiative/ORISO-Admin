import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import AltRouteOutlined from '@mui/icons-material/AltRoute';
import { CardEditable } from '../../../../../components/CardEditable';
import { getMatchingCriteria, putMatchingCriteria } from '../../../../../api/agency/matchingCriteria';
import { httpJourneyStore } from '../../../../../api/journeys/journeys';
import { useTenantTopics } from '../../../../../hooks/useTenantTopics';
import { shippedJourneys, type JourneyTopic } from '../../../../../components/Journeys/journey';
import {
    ConditionRulesEditor,
    conditionText,
    defaultSource,
    emptyRule,
} from '../../../../../components/Journeys/ConditionRulesEditor';
import {
    isConditionComplete,
    isRuleOutdated,
    matchingSources,
    toMatchingCriteria,
    type ConditionSource,
    type EditableCondition,
} from '../../../../../components/Journeys/stepConditions';
import styles from '../../../../../components/Journeys/styles.module.scss';
import { M3Button } from '../../../../../components/M3Button';

const NO_CRITERIA: EditableCondition = { match: 'all', rules: [] };

interface CriteriaFieldProps {
    value: EditableCondition;
    onChange: (value: EditableCondition) => void;
    /** Leaving edit mode without saving drops the draft. */
    onLeave: () => void;
    sources: ConditionSource[];
    topics: JourneyTopic[];
    language: string;
    editing: boolean;
}

/** The criteria: their text when read, the rules editor when edited. */
const CriteriaField = ({
    value: condition,
    onChange,
    onLeave,
    sources,
    topics,
    language,
    editing,
}: CriteriaFieldProps) => {
    const { t } = useTranslation();
    useEffect(() => {
        if (!editing) onLeave();
    }, [editing, onLeave]);
    const outdated = condition.rules.filter((rule) => isRuleOutdated(rule, sources)).length;

    if (!editing) {
        return (
            <div className={styles.section} data-testid="agency-matching-summary">
                <p className={styles.intro}>
                    {condition.rules.length > 0
                        ? conditionText(condition, sources, topics, language, t)
                        : t('agency.edit.matching.none')}
                </p>
                {outdated > 0 && (
                    <div className={styles.warning} role="status" data-testid="agency-matching-outdated">
                        <p>{t('agency.edit.matching.outdated', { count: outdated })}</p>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className={styles.section}>
            {condition.rules.length === 0 && (
                <>
                    <p className={styles.help}>
                        {t(sources.length > 0 ? 'agency.edit.matching.none' : 'agency.edit.matching.noSources')}
                    </p>
                    {sources.length > 0 && (
                        <div>
                            <M3Button
                                variant="outlined"
                                onClick={() => onChange({ match: 'all', rules: [emptyRule(defaultSource(sources))] })}
                            >
                                {t('agency.edit.matching.add')}
                            </M3Button>
                        </div>
                    )}
                </>
            )}
            {condition.rules.length > 0 && (
                <ConditionRulesEditor
                    condition={condition}
                    sources={sources}
                    topics={topics}
                    language={language}
                    onChange={(next) => onChange(next)}
                    testId="agency-matching-rules"
                />
            )}
        </div>
    );
};

interface AgencyMatchingCriteriaProps {
    agencyId: string;
}

/**
 * Tile "Vermittlung" of a Beratungsstelle (ADR-040 decision 11): when the registration offers
 * this centre, beyond its topics and postcode areas. Rules read the choice questions of the
 * platform's registration check-in and the ticked topics. A rule whose question, option or
 * version changed since is flagged as outdated; it does not hold until someone fixes it.
 */
export const AgencyMatchingCriteria = ({ agencyId }: AgencyMatchingCriteriaProps) => {
    const { t, i18n } = useTranslation();
    // The check-in texts exist in German at least; the admin's language when it has them.
    const language = i18n?.language?.split('-')[0] ?? 'de';
    const client = useQueryClient();
    const criteriaKey = ['AGENCY_MATCHING', agencyId];
    const criteria = useQuery({ queryKey: criteriaKey, queryFn: () => getMatchingCriteria(agencyId) });
    const journeys = useQuery({ queryKey: ['JOURNEYS', 'platform'], queryFn: () => httpJourneyStore.loadPlatform() });
    const { data: tenantTopics } = useTenantTopics(true);
    const topics = useMemo<JourneyTopic[]>(
        () =>
            (tenantTopics ?? [])
                .filter((topic) => topic.id !== null)
                .map((topic) => ({ id: topic.id as number, name: topic.name })),
        [tenantTopics],
    );
    const sources = useMemo(() => {
        const stored = journeys.data?.map((entry) => entry.journey) ?? [];
        return matchingSources(stored.length > 0 ? stored : shippedJourneys(topics));
    }, [journeys.data, topics]);
    const save = useMutation({
        mutationFn: (condition: EditableCondition) =>
            putMatchingCriteria(agencyId, toMatchingCriteria(condition, sources)),
        onSettled: () => client.invalidateQueries({ queryKey: criteriaKey }),
    });

    const failed = criteria.isError || journeys.isError;
    const stored = criteria.data ?? NO_CRITERIA;
    const [draft, setDraft] = useState<EditableCondition>(stored);
    const [incomplete, setIncomplete] = useState(false);
    const reset = useMemo(
        () => () => {
            setDraft(stored);
            setIncomplete(false);
        },
        [stored],
    );

    return (
        <CardEditable
            allowUnsavedChanges
            allowEdit={!save.isPending}
            isLoading={criteria.isLoading || journeys.isLoading}
            titleKey="agency.edit.matching.title"
            headerIcon={<AltRouteOutlined />}
            variant="dialog"
            editButtonPlacement="footer"
            // Without the stored criteria a save could silently drop rules the admin never saw.
            readOnlyAccess={failed}
            readOnlyHint={failed ? t('agency.edit.matching.loadFailed') : undefined}
            onSave={(_formData, options) => {
                if (draft.rules.length > 0 && !isConditionComplete(draft)) {
                    setIncomplete(true);
                    options?.onError?.();
                    return;
                }
                save.mutate(draft, { onError: (error) => options?.onError?.(error) });
            }}
        >
            {({ editing }) => (
                <>
                    <p className={styles.help}>{t('agency.edit.matching.text')}</p>
                    {failed && (
                        <div className={styles.warning} role="alert" data-testid="agency-matching-load-failed">
                            <p>{t('agency.edit.matching.loadFailed')}</p>
                        </div>
                    )}
                    <CriteriaField
                        value={editing ? draft : stored}
                        onChange={(next) => {
                            setDraft(next);
                            setIncomplete(false);
                        }}
                        onLeave={reset}
                        sources={sources}
                        topics={topics}
                        language={language}
                        editing={editing}
                    />
                    {editing && incomplete && (
                        <p className={styles.help} role="alert">
                            {t('agency.edit.matching.incomplete')}
                        </p>
                    )}
                </>
            )}
        </CardEditable>
    );
};
