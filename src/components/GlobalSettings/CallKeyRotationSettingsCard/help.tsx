import { TilePicture } from '../../TileFill';
import type { TileHelpTopic } from '../../TileHelp';
// Stand-in drawings until the five scenes in tile-help/README.md are generated.
import keyPicture from '../../../resources/img/tile-help/recovery.webp';
import arrivePicture from '../../../resources/img/tile-help/guest.webp';
import leavePicture from '../../../resources/img/tile-help/guest-accounts/chat.webp';
import joinPicture from '../../../resources/img/tile-help/invite.webp';
import talkPicture from '../../../resources/img/tile-help/conversation.webp';
import groupPicture from '../../../resources/img/tile-help/circle.webp';

const slide = (id: string, picture: string) => ({
    id,
    titleKey: `tileHelp.callKeyRotation.${id}.title`,
    bodyKey: `tileHelp.callKeyRotation.${id}.body`,
    visual: <TilePicture src={picture} />,
});

export const callKeyRotationHelp: TileHelpTopic = {
    id: 'callKeyRotation',
    titleKey: 'globalSettings.callKeyRotation.title',
    essenceKey: 'tileHelp.callKeyRotation.essence',
    slides: [
        slide('keys', keyPicture),
        slide('joinAndLeave', arrivePicture),
        slide('join', joinPicture),
        slide('leave', leavePicture),
        slide('never', talkPicture),
        slide('joinLimit', groupPicture),
    ],
};
