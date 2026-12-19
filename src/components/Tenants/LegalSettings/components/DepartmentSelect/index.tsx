import { useTranslation } from 'react-i18next';
import { TopicIcon } from '../../../../CustomIcons/LegalIcons';
import { SplitDropdown } from '../../../../FormPluginEditor/SplitDropdown';
import styles from './styles.module.scss';

/** Sentinel for the agency-wide text every department inherits until it publishes its own. */
export const ALL_DEPARTMENTS = 'all';

export interface DepartmentOption {
    id: number;
    name: string;
    /**
     * This Fachbereich has published a text of its own and no longer inherits the agency-wide
     * one. `undefined` means the backend did not report it (older deployment) — the entry is
     * then rendered without any claim either way, which is honest; a missing marker must not
     * read as "still inherits".
     */
    hasOwnText?: boolean;
}

interface DepartmentSelectProps {
    departments: DepartmentOption[];
    /** `ALL_DEPARTMENTS` or a topic id. */
    value: number | typeof ALL_DEPARTMENTS;
    onChange: (value: number | typeof ALL_DEPARTMENTS) => void;
    /** Blocks switching while a save or publish of the current text is in flight. */
    disabled?: boolean;
    /**
     * Offer "Alle Fachbereiche" even for a single Fachbereich — when it is the current view or
     * holds an agency-wide draft that would otherwise be unreachable (#1724).
     */
    offerAll?: boolean;
    /** Topic ids whose own text the pending agency-wide draft replaces when published (#1724). */
    replacedOnPublish?: number[];
}

/**
 * Fachbereich switcher for the agency legal-text editors, rendered in the editor's lower function
 * bar between language and version (Figma `Admin.ORISO` 1261:52149, `topicSlot`).
 *
 * "Alle Fachbereiche" edits the agency-wide text, which every department inherits (chain: Träger →
 * Agentur → Fachbereich). Selecting a single Fachbereich opens a draft copy of whatever that
 * department currently shows; publishing it breaks the inheritance and the department carries its
 * own text from then on (ADR-014 amendment 2026-07-28).
 *
 * The menu opens on a header naming the choice (#812) — antd's own labelled group, the same
 * pattern `DpiaSectionSelect` and `TemplateSplitButton` use on this control, so the header
 * titles the options for a screen reader instead of sitting among them as an inert entry.
 *
 * Departments that already left the inherited text are marked (#583): an admin editing the
 * agency-wide text has to see who will *not* receive the change — the one thing that matters when
 * a Beratungsstelle publishes a correction. The state comes from `departments[]` on the admin
 * agency read (ORISO-AgencyService#259) and therefore covers every Fachbereich, including ones
 * the admin never opened. Where the backend does not report it, entries carry no marker rather
 * than a wrong one.
 */
export const DepartmentSelect = ({
    departments,
    value,
    onChange,
    disabled = false,
    offerAll = false,
    replacedOnPublish = [],
}: DepartmentSelectProps) => {
    const { t } = useTranslation();

    // With no departments there is only the agency-wide text — a one-entry switcher is noise.
    if (departments.length === 0) {
        return null;
    }

    const allLabel = t('agency.legal.department.all', 'Alle Fachbereiche');
    const ownTextLabel = t('agency.legal.department.ownText', 'eigener Text');
    const replacedLabel = t('agency.legal.department.replacedOnPublish', 'eigener Text – wird ersetzt');
    const selected = value === ALL_DEPARTMENTS ? undefined : departments.find(({ id }) => id === value);
    // How many will NOT receive a change to the agency-wide text. Shown on the
    // "Alle Fachbereiche" entry, where that number is the actual decision input.
    const withOwnText = departments.filter(({ hasOwnText }) => hasOwnText).length;
    // One Fachbereich: the agency-wide text and that Fachbereich are the same choice (#1066, H4),
    // so the container preselects it and the menu does not offer the redundant entry — unless the
    // agency-wide text is shown or has a pending draft (#1724).
    const allEntries =
        departments.length > 1 || offerAll
            ? [
                  {
                      key: ALL_DEPARTMENTS,
                      label: (
                          <span className={styles.entry}>
                              <span>{allLabel}</span>
                              {withOwnText > 0 && (
                                  <span className={styles.excludedHint} data-testid="departments-with-own-text">
                                      {t('agency.legal.department.notInheriting', {
                                          count: withOwnText,
                                          defaultValue: '{{count}} mit eigenem Text',
                                      })}
                                  </span>
                              )}
                          </span>
                      ),
                  },
                  { type: 'divider' as const },
              ]
            : [];

    return (
        <SplitDropdown
            disabled={disabled}
            // The house Fachbereich/topic glyph (Icons Master File `topic_400_24px`),
            // not MUI's `Groups`: this control picks a THEME, not a group of people, and
            // the legal editors draw from the ORISO set (LegalIcons) rather than MUI.
            // Outline, not `TopicFilledIcon` — the filled variant is this set's SELECTED
            // state (see PillSelect's `icon` / `selectedIcon` pair); a resting leading
            // glyph on a closed dropdown is the default state.
            icon={<TopicIcon aria-hidden="true" />}
            label={selected?.name ?? allLabel}
            title={t('agency.legal.department.choose', 'Fachbereich wählen')}
            menu={{
                selectable: true,
                selectedKeys: [String(value)],
                items: [
                    {
                        key: 'department-choice',
                        type: 'group' as const,
                        label: t('agency.legal.department.menuHeader', 'Fachbereich auswählen'),
                        children: [
                            ...allEntries,
                            ...departments.map(({ id, name, hasOwnText }) => ({
                                key: String(id),
                                label: (
                                    <span className={styles.entry}>
                                        <span>{name}</span>
                                        {hasOwnText && replacedOnPublish.includes(id) && (
                                            <span
                                                className={styles.ownTextTag}
                                                data-testid={`replaced-on-publish-${id}`}
                                            >
                                                {replacedLabel}
                                            </span>
                                        )}
                                        {hasOwnText && !replacedOnPublish.includes(id) && (
                                            <span className={styles.ownTextTag} data-testid={`own-text-${id}`}>
                                                {ownTextLabel}
                                            </span>
                                        )}
                                    </span>
                                ),
                            })),
                        ],
                    },
                ],
                onClick: ({ key }) => onChange(key === ALL_DEPARTMENTS ? ALL_DEPARTMENTS : Number(key)),
            }}
        />
    );
};

export default DepartmentSelect;
