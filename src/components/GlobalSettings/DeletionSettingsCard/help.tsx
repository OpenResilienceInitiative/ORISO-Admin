import { TilePicture } from '../../TileFill';
import type { TileHelpSlide, TileHelpTopic } from '../../TileHelp';
import inactivePicture from '../../../resources/img/tile-help/inactive.webp';
import inactivityPeriodPicture from '../../../resources/img/tile-help/inactivity/period.webp';
import noticePicture from '../../../resources/img/tile-help/notice.webp';
import recoveryPicture from '../../../resources/img/tile-help/recovery.webp';
import { CONFIGURATION_LOG_PATH } from './configurationLogPath';

/** Promises the link to a value's history only once the configuration log has a route. */
export const validitySlide = (logPath?: string): TileHelpSlide => ({
    id: 'log',
    titleKey: logPath
        ? 'globalSettings.deletion.help.slide.log.title'
        : 'globalSettings.deletion.help.slide.since.title',
    bodyKey: logPath ? 'globalSettings.deletion.help.slide.log.body' : 'globalSettings.deletion.help.slide.since.body',
    visual: <TilePicture src={noticePicture} />,
});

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
        validitySlide(CONFIGURATION_LOG_PATH),
    ],
};
