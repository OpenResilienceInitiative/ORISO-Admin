import type { DpiaMasterData, DpiaKeyFigureName } from '../../types/dpiaMasterData';
import type { KeyFigure } from './dpiaContent';
import { dpiaValue } from './DpiaChapterShared';

const KEY_FIGURE_NAMES: readonly DpiaKeyFigureName[] = [
    'tenants',
    'counsellingCentres',
    'activeCounsellors',
    'registeredClients',
];

const labels: Record<DpiaKeyFigureName, string> = {
    tenants: 'Träger',
    counsellingCentres: 'Beratungsstellen',
    activeCounsellors: 'aktive Beratende',
    registeredClients: 'registrierte Ratsuchende',
};

/** No sample fallback: count zero is real, null and blank values remain visibly missing. */
export const toDpiaKeyFigures = (masterData?: DpiaMasterData | null): KeyFigure[] =>
    KEY_FIGURE_NAMES.map((name) => {
        const figure = masterData?.keyFigures?.[name];
        return {
            label: labels[name],
            value:
                figure?.count != null && Number.isFinite(figure.count)
                    ? figure.count.toLocaleString('de-DE')
                    : 'Nicht hinterlegt',
            asOfDate: dpiaValue(figure?.asOfDate),
        };
    });
