import { Fragment, useId, useRef, useState, type ReactNode } from 'react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PauseCircleOutlineOutlinedIcon from '@mui/icons-material/PauseCircleOutlineOutlined';
import RestoreFromTrashOutlinedIcon from '@mui/icons-material/RestoreFromTrashOutlined';
import { Link } from 'react-router-dom';
import { AdminEmpty } from '../../../components/AdminEmpty';
import {
    DataTable,
    DataTableCell,
    DataTableHeader,
    DataTablePagination,
    DataTableRow,
    type DataTableColumn,
    type DataTableSort,
} from '../../../components/DataTable';
import { IconButton } from '../../../components/IconButton';
import { PersonCell } from '../../../components/UserTable/PersonCell';
import { RowMenu, type RowMenuItem } from '../../../components/UserTable/RowMenu';
import { RelativeTime } from '../../../components/UserTable/RelativeTime';
import { ScopeChip } from '../../../components/UserTable/ScopeChip';
import { SortPill, type NameSortField, type SortPillValue } from '../../../components/UserTable/SortPill';
import { StatusBadge } from '../../../components/UserTable/StatusBadge';
import { PermissionAction } from '../../../enums/PermissionAction';
import { TypeOfUser } from '../../../enums/TypeOfUser';
import { useUserPermissions } from '../../../hooks/useUserPermission';
import type { CounselorData } from '../../../types/counselor';
import { resolveDisplayStatus } from '../../../types/userDisplayStatus';
import { getDomain } from '../../../utils/getDomain';
import { getLastUpdatedAt } from './formatLastUpdated';
import { CentreList } from './CentreList';
import { UserCardList } from './UserCardList';
import { useUserTableLayout } from './useUserTableLayout';
import { getVisibleColumns, USER_TABLE_CONFIGS } from './userTableConfigs';
import {
    hasDeletionWindow,
    DATE_SORT_FIELD,
    displayName,
    displayUsername,
    hasOtherIdentityFor,
    NAME_SORT_FIELD,
    nameFieldOf,
    sortColumnOf,
} from './userRows';
import styles from './userDataTable.module.scss';

export interface UserDataTableProps {
    sectionId: TypeOfUser;
    rows: CounselorData[];
    loading: boolean;
    showTenant: boolean;
    showSubdomain: boolean;
    canEditOrDelete: boolean;
    /** Server order as sent by the API, e.g. `UPDATE_DATE` / `DESC`. */
    sortBy: string;
    order: string;
    onSortChange: (sortBy: string, order: 'ASC' | 'DESC') => void;
    onEdit: (row: CounselorData) => void;
    onDelete: (row: CounselorData) => void;
    /** Only passed where the caller may end a running deletion (consultants); shown on IN_DELETION rows. */
    onCancelDeletion?: (row: CounselorData) => void;
    onPauseDeletion?: (row: CounselorData) => void;
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
    ariaLabel?: string;
}

/**
 * Users-hub table: one two-line row per person, arrows only where the server can sort.
 * Below 1280 Träger and Stellen share a column, below 1024 actions move into ⋯, below 768 cards.
 */
export const UserDataTable = ({
    sectionId,
    rows,
    loading,
    showTenant,
    showSubdomain,
    canEditOrDelete,
    sortBy,
    order,
    onSortChange,
    onEdit,
    onDelete,
    onCancelDeletion,
    onPauseDeletion,
    page,
    pageSize,
    total,
    onPageChange,
    onPageSizeChange,
    ariaLabel,
}: UserDataTableProps) => {
    const { t } = useTranslation();
    const { can } = useUserPermissions();
    const [openRows, setOpenRows] = useState<string[]>([]);
    const tableId = useId();
    const centresId = (row: CounselorData) => `${tableId}-centres-${row.id}`;
    const [pickedNameField, setPickedNameField] = useState<NameSortField>('lastname');

    const containerRef = useRef<HTMLDivElement>(null);
    const layout = useUserTableLayout(containerRef);
    const narrow = layout === 'compact' || layout === 'tablet';

    const config = USER_TABLE_CONFIGS[sectionId];
    const configColumns = getVisibleColumns(sectionId, { showTenant, showSubdomain });
    const configColumn = (key: string) => configColumns.find((column) => column.key === key);
    const has = (key: string) => configColumn(key) != null;
    const canEdit = canEditOrDelete && can(PermissionAction.Update, config.updateResource);
    const canDelete = canEditOrDelete && can(PermissionAction.Delete, config.updateResource);
    const canExpand = (row: CounselorData) => config.showAgencyExpand && (row.agencies?.length ?? 0) > 1;

    const activeColumn = sortColumnOf(sortBy);
    const nameField = nameFieldOf(sortBy) ?? pickedNameField;
    const sort: DataTableSort | null = activeColumn
        ? { key: activeColumn, direction: order === 'DESC' ? 'desc' : 'asc' }
        : null;

    const handleSort = (next: DataTableSort | null) => {
        if (!next) return;
        const direction = next.direction === 'desc' ? 'DESC' : 'ASC';
        onSortChange(next.key === 'name' ? NAME_SORT_FIELD[nameField] : DATE_SORT_FIELD, direction);
    };

    const pickNameField = (field: NameSortField) => {
        setPickedNameField(field);
        onSortChange(NAME_SORT_FIELD[field], activeColumn === 'name' && order === 'DESC' ? 'DESC' : 'ASC');
    };

    const identityLabel = t(
        sectionId === TypeOfUser.Consultants ? 'users.table.alsoTenantAdmin' : 'users.table.alsoConsultant',
    );

    const contextLabels: Record<string, string> = {
        tenant: t('tenantName'),
        subdomain: t('tenantAdmins.form.subdomain'),
        agency: t('agency'),
    };
    const contextKeys = Object.keys(contextLabels).filter(has);
    // Narrow widths fold every context column (Träger, subdomain, centres) into one.
    const foldedContext: DataTableColumn[] = contextKeys.length
        ? [{ key: 'context', label: contextKeys.map((key) => contextLabels[key]).join(' · ') }]
        : [];
    const contextColumns: DataTableColumn[] = narrow
        ? foldedContext
        : contextKeys.map((key) => ({ key, label: contextLabels[key] }));

    // Tablet hides the date column, so its sort moves into the pill.
    const dateInPill = layout === 'tablet' && !!configColumn('lastUpdated')?.sortable;

    const actionsWidth = { wide: 140, compact: config.showAgencyExpand ? 136 : 104, tablet: 64, phone: 0 }[layout];

    const columns: DataTableColumn[] = [
        {
            key: 'name',
            label: t('userTable.columns.name', 'Name'),
            sortable: !!configColumn('lastname')?.sortable,
            addon: configColumn('lastname')?.sortable && (
                <span className={styles.pill}>
                    <SortPill
                        value={dateInPill && activeColumn === 'lastUpdated' ? 'lastUpdated' : nameField}
                        onChange={(value: SortPillValue) =>
                            value === 'lastUpdated' ? onSortChange(DATE_SORT_FIELD, 'DESC') : pickNameField(value)
                        }
                        compact={narrow}
                        withDate={dateInPill}
                        dateDirection={sort?.direction}
                    />
                </span>
            ),
        },
        ...contextColumns,
        ...(has('status') && config.showStatus
            ? [{ key: 'status', label: t('status'), width: narrow ? 120 : 150 }]
            : []),
        ...(has('lastUpdated') && layout !== 'tablet'
            ? [
                  {
                      key: 'lastUpdated',
                      label: t('users.table.lastUpdated'),
                      sortable: !!configColumn('lastUpdated')?.sortable,
                      firstDirection: 'desc' as const,
                      width: narrow ? 132 : 190,
                  },
              ]
            : []),
        {
            key: 'actions',
            label: '',
            ariaLabel: t('userTable.columns.actions', 'Aktionen'),
            align: 'right',
            width: actionsWidth,
        },
    ];

    const toggleRow = (id: string) =>
        setOpenRows((current) => (current.includes(id) ? current.filter((rowId) => rowId !== id) : [...current, id]));

    const renderCell = (key: string, row: CounselorData) => {
        const name = displayName(row);
        switch (key) {
            case 'name':
                return (
                    <PersonCell
                        name={name}
                        email={row.email}
                        username={row.username && displayUsername(row.username)}
                        alsoLabel={
                            has('hasOtherIdentity') && hasOtherIdentityFor(sectionId, row) ? identityLabel : undefined
                        }
                    />
                );
            case 'tenant':
                return row.tenantId ? <ScopeChip kind="tenant" id={row.tenantId} name={row.tenantName} /> : null;
            case 'subdomain':
                return row.tenantSubdomain ? (
                    <Link target="_blank" to={`//${getDomain(row.tenantSubdomain)}`}>
                        {getDomain(row.tenantSubdomain)}
                    </Link>
                ) : null;
            case 'agency': {
                const [first] = row.agencies ?? [];
                if (!first) return null;
                return (
                    <span className={styles.firstCentre}>
                        <ScopeChip
                            kind="agency"
                            id={first.id ?? ''}
                            name={first.name ?? ''}
                            postcode={first.postcode}
                            city={first.city}
                        />
                        {row.agencies.length > 1 && <span className={styles.more}>+{row.agencies.length - 1}</span>}
                    </span>
                );
            }
            case 'status':
                return <StatusBadge status={resolveDisplayStatus(row)} accountStatus={row} />;
            case 'lastUpdated': {
                const date = getLastUpdatedAt(row);
                return date ? <RelativeTime value={date.toISOString()} /> : '—';
            }
            case 'context':
                return (
                    <span className={styles.context}>
                        {contextKeys.map((contextKey) => (
                            <Fragment key={contextKey}>{renderCell(contextKey, row)}</Fragment>
                        ))}
                    </span>
                );
            case 'actions': {
                const isOpen = openRows.includes(row.id);
                const pending = row.status === 'IN_DELETION';
                if (layout === 'tablet') {
                    const items: RowMenuItem[] = [
                        ...(canExpand(row)
                            ? [
                                  {
                                      key: 'centres',
                                      label: isOpen
                                          ? t('userTable.rowMenu.hideCentres', 'Beratungsstellen ausblenden')
                                          : t('userTable.rowMenu.showCentres', 'Beratungsstellen zeigen'),
                                      icon: isOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />,
                                      onSelect: () => toggleRow(row.id),
                                  },
                              ]
                            : []),
                        ...(canEdit
                            ? [
                                  {
                                      key: 'edit',
                                      label: t('edit'),
                                      icon: <EditOutlinedIcon />,
                                      disabled: pending,
                                      onSelect: () => onEdit(row),
                                  },
                              ]
                            : []),
                        ...(hasDeletionWindow(row) && onCancelDeletion
                            ? [
                                  {
                                      key: 'cancelDeletion',
                                      label: t('deletionWindow.cancel.action'),
                                      icon: <RestoreFromTrashOutlinedIcon />,
                                      onSelect: () => onCancelDeletion(row),
                                  },
                              ]
                            : []),
                        ...(hasDeletionWindow(row) && onPauseDeletion
                            ? [
                                  {
                                      key: 'pauseDeletion',
                                      label: t('deletionWindow.pause.action'),
                                      icon: <PauseCircleOutlineOutlinedIcon />,
                                      onSelect: () => onPauseDeletion(row),
                                  },
                              ]
                            : []),
                        ...(canDelete
                            ? [
                                  {
                                      key: 'delete',
                                      label: t('delete'),
                                      icon: <DeleteOutlinedIcon />,
                                      tone: 'error' as const,
                                      disabled: pending,
                                      onSelect: () => onDelete(row),
                                  },
                              ]
                            : []),
                    ];
                    return items.length > 0 ? (
                        <RowMenu
                            items={items}
                            ariaLabel={t('userTable.rowMenu.label', 'Weitere Aktionen für {{name}}', { name })}
                        />
                    ) : null;
                }
                return (
                    <span className={styles.actions}>
                        {canExpand(row) && (
                            <IconButton
                                icon={isOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                                ariaLabel={
                                    isOpen
                                        ? t('userTable.centres.hide', 'Beratungsstellen von {{name}} ausblenden', {
                                              name,
                                          })
                                        : t('userTable.centres.show', 'Beratungsstellen von {{name}} anzeigen', {
                                              name,
                                          })
                                }
                                ariaExpanded={isOpen}
                                ariaControls={centresId(row)}
                                onClick={() => toggleRow(row.id)}
                            />
                        )}
                        {canEdit && (
                            // Product-tour anchor: "open this account" click step.
                            <span className={styles.tourAnchor} data-tour-target="users-row-edit">
                                <IconButton
                                    icon={<EditOutlinedIcon />}
                                    ariaLabel={t('userTable.card.edit', '{{name}} bearbeiten', { name })}
                                    disabled={pending}
                                    onClick={() => onEdit(row)}
                                />
                            </span>
                        )}
                        {hasDeletionWindow(row) && onCancelDeletion && (
                            <IconButton
                                icon={<RestoreFromTrashOutlinedIcon />}
                                ariaLabel={t('deletionWindow.cancel.action')}
                                onClick={() => onCancelDeletion(row)}
                            />
                        )}
                        {hasDeletionWindow(row) && onPauseDeletion && (
                            <IconButton
                                icon={<PauseCircleOutlineOutlinedIcon />}
                                ariaLabel={t('deletionWindow.pause.action')}
                                onClick={() => onPauseDeletion(row)}
                            />
                        )}
                        {canDelete && (
                            <IconButton
                                icon={<DeleteOutlinedIcon />}
                                ariaLabel={t('userTable.card.delete', '{{name}} löschen', { name })}
                                disabled={pending}
                                onClick={() => onDelete(row)}
                            />
                        )}
                    </span>
                );
            }
            default:
                return null;
        }
    };

    const cardFacts = (row: CounselorData) => {
        const facts: [string, ReactNode][] = [
            [t('tenantName'), has('tenant') ? renderCell('tenant', row) : null],
            [t('tenantAdmins.form.subdomain'), has('subdomain') ? renderCell('subdomain', row) : null],
            [t('agency'), has('agency') && row.agencies?.length ? <CentreList row={row} /> : null],
            [t('users.table.lastUpdated'), has('lastUpdated') ? renderCell('lastUpdated', row) : null],
            [identityLabel, has('hasOtherIdentity') && hasOtherIdentityFor(sectionId, row) ? t('yes') : null],
        ];
        return (
            <dl className={styles.facts}>
                {facts
                    .filter(([, value]) => value != null)
                    .map(([label, value]) => (
                        <div key={label} className={styles.fact}>
                            <dt>{label}</dt>
                            <dd>{value}</dd>
                        </div>
                    ))}
            </dl>
        );
    };

    return (
        <div
            ref={containerRef}
            className={styles.responsiveContainer}
            data-testid="account-list"
            data-tour-target="users-list"
        >
            {layout === 'phone' ? (
                <UserCardList
                    rows={rows}
                    loading={loading}
                    page={page}
                    total={total}
                    onLoadMore={() => onPageChange(page + 1)}
                    onEdit={canEdit ? onEdit : undefined}
                    onDelete={canDelete ? onDelete : undefined}
                    onCancelDeletion={onCancelDeletion}
                    onPauseDeletion={onPauseDeletion}
                    details={cardFacts}
                    ariaLabel={ariaLabel}
                />
            ) : (
                <DataTable
                    ariaLabel={ariaLabel}
                    className={classNames(styles.table, { [styles.narrow]: narrow })}
                    header={<DataTableHeader columns={columns} sort={sort} onSortChange={handleSort} sortRequired />}
                    loading={loading}
                    skeletonColumns={columns.length}
                    isEmpty={rows.length === 0}
                    empty={<AdminEmpty />}
                    footer={
                        <DataTablePagination
                            page={page}
                            pageSize={pageSize}
                            total={total}
                            onPageChange={onPageChange}
                            onPageSizeChange={onPageSizeChange}
                        />
                    }
                >
                    {rows.map((row, rowIndex) => (
                        <DataTableRow
                            key={row.id}
                            expanded={openRows.includes(row.id)}
                            expandedContent={<CentreList row={row} id={centresId(row)} />}
                            expansionColSpan={columns.length}
                        >
                            {columns.map((column) => (
                                <DataTableCell key={column.key} align={column.align}>
                                    {column.key === 'actions' && rowIndex === 0 ? (
                                        // Product-tour anchor: the first row's actions stand for every row.
                                        <span className={styles.tourAnchor} data-tour-target="users-row-actions">
                                            {renderCell(column.key, row)}
                                        </span>
                                    ) : (
                                        renderCell(column.key, row)
                                    )}
                                </DataTableCell>
                            ))}
                        </DataTableRow>
                    ))}
                </DataTable>
            )}
        </div>
    );
};
