import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { M3Button } from '../M3Button';
import { Modal } from '../Modal';
import type { ConversationType } from '../ConversationModules/conversationModule';
import type { ChatTypeCardKey } from '../Tenants/AppSettings/PermissionsSettings/types';
import { runtimeConfig } from '../../config/runtimeConfig';
import { useTenantTopics } from '../../hooks/useTenantTopics';
import { useUserRoles } from '../../hooks/useUserRoles.hook';
import { useUserPermissions } from '../../hooks/useUserPermission';
import { PermissionAction } from '../../enums/PermissionAction';
import { Resource } from '../../enums/Resource';
import { UserRole } from '../../enums/UserRole';
import { httpJourneyStore } from '../../api/journeys/journeys';
import type { Journey, JourneyTopic } from './journey';
import type { JourneyStore } from './journeyStore';
import { adminTranslator } from './journeyTranslation';
import { JourneysDialog } from './JourneysDialog';
import { GreetingTextsContext } from './GreetingTexts';
import { GreetingTextsForScope } from './GreetingTextsForScope';
import { JourneyTileEntry } from './index';
import { useJourneyWorkspace, type JourneyBase, type JourneyScope, type JourneyWorkspace } from './useJourneyWorkspace';
import styles from './styles.module.scss';

/** The conversation type of each tile in Funktionszugriff. */
export const TYPE_OF_TILE: Record<ChatTypeCardKey, ConversationType> = {
    oneOnOne: 'AGENCY_COUNSELLING',
    liveChat: 'LIVE_CHAT',
    group: 'SELF_HELP',
    groupInternal: 'INTERNAL_GROUP',
};

export interface JourneysInTiles {
    /** For `PermissionsSettingsView`; undefined while journeys are switched off or out of reach. */
    renderJourneys?: (cardKey: ChatTypeCardKey) => ReactNode;
    /** The open dialog, if any; render it beside the view. */
    dialog: ReactNode;
}

/** Why saving failed, said to the editor, with the one way on. */
const SaveFailure = ({ workspace, onReload }: { workspace: JourneyWorkspace; onReload: () => void }) => {
    const { t } = useTranslation();
    if (!workspace.failure) return null;
    return (
        <div className={styles.warning} role="alert" data-testid="journeys-save-failure">
            <p className={styles.noticeTitle}>{t(`journeys.saveFailure.${workspace.failure}.title`)}</p>
            <p>{t(`journeys.saveFailure.${workspace.failure}.text`)}</p>
            {workspace.failure === 'conflict' && (
                <div className={styles.failureActions}>
                    <M3Button variant="tonal" onClick={onReload}>
                        {t('journeys.saveFailure.conflict.reload')}
                    </M3Button>
                </div>
            )}
        </div>
    );
};

/** Tile content while the journeys cannot be shown: loading, failed, or nothing to layer on yet. */
const TileState = ({ text, alert }: { text: string; alert?: boolean }) => (
    <p className={styles.help} role={alert ? 'alert' : undefined} data-testid="journeys-tile-state">
        {text}
    </p>
);

/** The journeys shown are only the shipped suggestion (#1661); the tile and the dialog say so. */
const SuggestionNotice = ({ children }: { children?: ReactNode }) => {
    const { t } = useTranslation();
    return (
        <div className={styles.notice} role="note" data-testid="journeys-suggestion">
            <p className={styles.noticeTitle}>{t('journeys.suggestion.title')}</p>
            {children}
        </div>
    );
};

/** What the first save stores: every conversation type and every topic at once (#1661). */
const FirstSaveScope = ({ topics }: { topics: JourneyTopic[] }) => {
    const { t } = useTranslation();
    return (
        <>
            <p>{t('journeys.suggestion.confirm.scope')}</p>
            {topics.length > 0 && (
                <p>{t('journeys.suggestion.confirm.topics', { topics: topics.map(({ name }) => name).join(', ') })}</p>
            )}
        </>
    );
};

/**
 * The journeys on the conversation type tiles of Funktionszugriff (ORISO-Admin#1571): loaded from
 * and saved to UserService, per level. Off unless `JOURNEYS_ENABLED` is "true". Below the platform
 * a level edits only its own phases, and only once the platform has stored its journeys.
 */
const useMountedJourneys = (scope: JourneyScope, store: JourneyStore): JourneysInTiles => {
    const { t } = useTranslation();
    const { hasRole, isSuperAdmin } = useUserRoles();
    const { can } = useUserPermissions();
    // A centre builds on its Träger's layer: without the Träger known there is nothing safe to show.
    const on =
        scope.level === 'platform' ||
        (scope.level === 'tenant' ? Boolean(scope.tenantId) : Boolean(scope.agencyId && scope.tenantId));
    const topicQuery = useTenantTopics(false, on, { failClosed: true });
    const topics = useMemo<JourneyTopic[] | undefined>(
        () =>
            topicQuery.data
                ?.filter((topic): topic is typeof topic & { id: number } => typeof topic.id === 'number')
                .map((topic) => ({ id: topic.id, name: topic.name, active: topic.status !== 'INACTIVE' })),
        [topicQuery.data],
    );
    const workspace = useJourneyWorkspace(store, scope, topics, on, false);
    // The dialog edits what was there when it opened, and saves against exactly those versions.
    const [opened, setOpened] = useState<{
        type: ConversationType;
        base: JourneyBase;
        journeys: Journey[];
        /** The topics the shown suggestion was built for; unset when the journeys are stored. */
        suggestedFor?: JourneyTopic[];
    }>();
    // Taking over the suggestion unchanged, against the state its confirmation opened with.
    const [adopting, setAdopting] = useState<{ base: JourneyBase; journeys: Journey[]; topics: JourneyTopic[] }>();
    const [greetingOpen, setGreetingOpen] = useState(false);
    const setOpen = (type?: ConversationType) =>
        setOpened(
            type && {
                type,
                base: workspace.base,
                journeys: workspace.journeys,
                suggestedFor: workspace.suggested ? topics ?? [] : undefined,
            },
        );
    // The translation endpoint answers Träger and platform admins only.
    const translator = isSuperAdmin || hasRole(UserRole.TenantAdmin) ? adminTranslator : undefined;

    if (!on) return { renderJourneys: undefined, dialog: null };

    const loadFailed = workspace.status === 'error' || topicQuery.isError;
    const renderJourneyEntry = (cardKey: ChatTypeCardKey) => {
        if (workspace.status === 'forbidden') return <TileState text={t('journeys.tile.noAccess')} />;
        if (loadFailed) return <TileState text={t('journeys.tile.notLoaded')} alert />;
        if (workspace.status === 'loading') return <TileState text={t('journeys.tile.loading')} />;
        const type = TYPE_OF_TILE[cardKey];
        return (
            <>
                {workspace.platformMissing && <TileState text={t('journeys.tile.platformFirst')} />}
                {workspace.suggested && (
                    <SuggestionNotice>
                        <p>{t('journeys.suggestion.text')}</p>
                        <div className={styles.failureActions}>
                            <M3Button
                                variant="tonal"
                                onClick={() =>
                                    setAdopting({
                                        base: workspace.base,
                                        journeys: workspace.journeys,
                                        topics: topics ?? [],
                                    })
                                }
                            >
                                {t('journeys.suggestion.adopt')}
                            </M3Button>
                        </div>
                    </SuggestionNotice>
                )}
                <JourneyTileEntry
                    type={type}
                    journeys={workspace.journeys}
                    topics={topics ?? []}
                    onOpen={workspace.platformMissing ? undefined : () => setOpen(type)}
                />
            </>
        );
    };

    const close = () => {
        workspace.dismissFailure();
        setOpen(undefined);
    };
    const pruned = opened ? workspace.prunedTopicsOf(opened.type) : 0;
    const dialog = opened && (
        <GreetingTextsContext.Provider value={<GreetingTextsForScope scope={scope} />}>
            <JourneysDialog
                key={opened.type}
                type={opened.type}
                journeys={opened.journeys}
                topics={topics ?? []}
                translator={translator}
                level={scope.level}
                saving={workspace.saving}
                saveBlocked={workspace.failure === 'conflict'}
                entry={opened.base.entry?.entry}
                notice={
                    <>
                        {opened.suggestedFor && (
                            <SuggestionNotice>
                                <FirstSaveScope topics={opened.suggestedFor} />
                            </SuggestionNotice>
                        )}
                        {pruned > 0 && (
                            <div className={styles.notice} role="status" data-testid="journeys-pruned-topics">
                                <p>{t('journeys.prunedTopics', { count: pruned })}</p>
                            </div>
                        )}
                        <SaveFailure
                            workspace={workspace}
                            onReload={() => {
                                workspace.reload();
                                setOpen(undefined);
                            }}
                        />
                    </>
                }
                onSave={async (next, entry) => {
                    if ((await workspace.save(next, opened.base, entry)).ok) setOpen(undefined);
                }}
                onClose={close}
            />
        </GreetingTextsContext.Provider>
    );
    const stopAdopting = () => {
        workspace.dismissFailure();
        setAdopting(undefined);
    };
    const adoptDialog = adopting && (
        <Modal
            titleKey="journeys.suggestion.confirm.title"
            okLabelKey="journeys.suggestion.adopt"
            cancelLabelKey="journeys.action.cancel"
            wrapperTestId="journeys-adopt"
            confirmLoading={workspace.saving}
            confirmDisabled={workspace.saving || workspace.failure === 'conflict'}
            onConfirm={async () => {
                if ((await workspace.save(adopting.journeys, adopting.base)).ok) setAdopting(undefined);
            }}
            onClose={stopAdopting}
        >
            <div className={styles.dialogBody}>
                <FirstSaveScope topics={adopting.topics} />
                <SaveFailure
                    workspace={workspace}
                    onReload={() => {
                        workspace.reload();
                        setAdopting(undefined);
                    }}
                />
            </div>
        </Modal>
    );
    const canEditGreeting = scope.level !== 'agency' && can(PermissionAction.Update, Resource.Tenant);
    const greetingSearchKey = scope.level === 'platform' ? 'settings.greeting.title' : 'tenants.erstantwort.title';

    return {
        renderJourneys: (cardKey) => (
            <>
                {renderJourneyEntry(cardKey)}
                {cardKey === 'oneOnOne' && canEditGreeting && (
                    <div className={styles.entryActions} data-search-tile={greetingSearchKey}>
                        <M3Button variant="text" onClick={() => setGreetingOpen(true)}>
                            {t('journeys.greetingTexts.open')}
                        </M3Button>
                    </div>
                )}
            </>
        ),
        dialog: (
            <>
                {dialog}
                {adoptDialog}
                {greetingOpen && (
                    <Modal
                        titleKey="journeys.greetingTexts.title"
                        descriptionKey="journeys.greetingTexts.help"
                        width={840}
                        scrollableBody
                        onClose={() => setGreetingOpen(false)}
                    >
                        <GreetingTextsForScope scope={scope} />
                    </Modal>
                )}
            </>
        ),
    };
};

const OFF: JourneysInTiles = { renderJourneys: undefined, dialog: null };

/**
 * The journeys on the conversation type tiles of Funktionszugriff (ORISO-Admin#1571). Off unless
 * `JOURNEYS_ENABLED` is "true"; then nothing of them loads, so pages work as before.
 */
export const useJourneysInTiles = (
    scope: JourneyScope,
    {
        store = httpJourneyStore,
        enabled = runtimeConfig.journeysEnabled,
    }: { store?: JourneyStore; enabled?: boolean } = {},
): JourneysInTiles =>
    // The switch comes from the runtime config and never changes while a page lives, so the hooks
    // inside run on every render or on none.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    enabled ? useMountedJourneys(scope, store) : OFF;
