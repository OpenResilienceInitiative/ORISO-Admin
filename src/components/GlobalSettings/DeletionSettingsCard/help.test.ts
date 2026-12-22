import { describe, expect, it } from 'vite-plus/test';
import { validitySlide } from './help';

describe('the help of the "Löschen" tile', () => {
    it('promises the link to the history only once the configuration log has a route', () => {
        expect(validitySlide('/admin/logs/configuration')).toMatchObject({
            titleKey: 'globalSettings.deletion.help.slide.log.title',
            bodyKey: 'globalSettings.deletion.help.slide.log.body',
        });
        expect(validitySlide()).toMatchObject({
            titleKey: 'globalSettings.deletion.help.slide.since.title',
            bodyKey: 'globalSettings.deletion.help.slide.since.body',
        });
    });
});
