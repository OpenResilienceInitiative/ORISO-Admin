import { TilePicture } from '../../TileFill';
import type { TileHelpTopic } from '../../TileHelp';
import inactivePicture from '../../../resources/img/tile-help/inactive.webp';
import inactivityPeriodPicture from '../../../resources/img/tile-help/inactivity/period.webp';
import noticePicture from '../../../resources/img/tile-help/notice.webp';
import recoveryPicture from '../../../resources/img/tile-help/recovery.webp';

/**
 * The info button of the "Löschen" tile (ADR-049 D8). Its own graphics are postponed; the slides
 * borrow pictures of related tiles until then.
 */
export const deletionHelp: TileHelpTopic = {
    id: 'deletion',
    titleKey: 'globalSettings.deletion.help.title',
    essenceKey: 'globalSettings.deletion.help.essence',
    slides: [
        {
            id: 'archive',
            titleKey: 'globalSettings.deletion.help.slide.archive.title',
            bodyKey: 'globalSettings.deletion.help.slide.archive.body',
            visual: <TilePicture src={recoveryPicture} />,
        },
        {
            id: 'presets',
            titleKey: 'globalSettings.deletion.help.slide.presets.title',
            bodyKey: 'globalSettings.deletion.help.slide.presets.body',
            visual: <TilePicture src={inactivityPeriodPicture} />,
        },
        {
            id: 'scope',
            titleKey: 'globalSettings.deletion.help.slide.scope.title',
            bodyKey: 'globalSettings.deletion.help.slide.scope.body',
            visual: <TilePicture src={inactivePicture} />,
        },
        {
            id: 'log',
            titleKey: 'globalSettings.deletion.help.slide.log.title',
            bodyKey: 'globalSettings.deletion.help.slide.log.body',
            visual: <TilePicture src={noticePicture} />,
        },
    ],
};
