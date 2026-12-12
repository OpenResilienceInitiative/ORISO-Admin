import type { ListBands } from '../../../hooks/useMeasuredListLayout';

/**
 * Container widths for the case handover log (docs/responsive-tables.md), measured in Chromium (Playwright,
 * 2026-12-11) on CaseHandoverLogs.stories.tsx in de-DE, the longest locale. With the state badges wrapping
 * between words and the longest content (LongContent stories: long names, an unbroken username), the seven
 * columns fit from 1120px of list container (1117px measured). On one line the badges needed about 1550px.
 * Below 1120px the requests become cards. There is no middle band: no column can fold into another. The
 * threshold stories assert both sides; re-measure when columns change.
 */
export const CASE_HANDOVER_LIST_BANDS: ListBands = { phoneBelow: 1120, wideFrom: 1120 };
