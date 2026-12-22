import { useEffect, useRef, useState } from 'react';
import { Alert } from 'antd';
import { useTranslation } from 'react-i18next';
import { addonServiceURL } from '../appConfig';
import {
    ADMIN_PAGE_SLOT,
    type AdminSlot,
    type AddonApp,
    type AddonHostProps,
    type AddonModule,
    type AvailableAddon,
} from './addonTypes';
import { loadAddonModule } from './loadAddonModule';
import { type AddonTenant, useAddonHostProps } from './useAddonHostProps';

const bootstraps = new WeakMap<AddonModule, Promise<void>>();

/** Runs a module's bootstrap once; later mounts await the same promise, a failed one may be retried. */
const bootstrapOnce = (module: AddonModule, props: AddonHostProps) => {
    let pending = bootstraps.get(module);
    if (!pending) {
        pending = Promise.resolve().then(async () => {
            await module.bootstrap?.(props);
        });
        bootstraps.set(module, pending);
        pending.catch(() => bootstraps.delete(module));
    }
    return pending;
};

export const addonEntryUrl = (baseUrl: string, addon: Pick<AvailableAddon, 'entry' | 'version'>) => {
    const separator = addon.entry.includes('?') ? '&' : '?';
    return `${baseUrl}${addon.entry}${separator}v=${encodeURIComponent(addon.version)}`;
};

interface AddonMountProps {
    addon: AvailableAddon;
    app: AddonApp;
    tenant: AddonTenant;
    /** The slot the app is mounted in; `admin.page` unless it has a navigation entry of its own. */
    slot?: AdminSlot;
    /** Injected in tests; defaults to the dynamic import of the bundle. */
    loader?: (url: string) => Promise<AddonModule>;
    baseUrl?: string;
}

/** Loads an add-on bundle and mounts one of its apps as an admin page. */
export const AddonMount = ({
    addon,
    app,
    tenant,
    slot = ADMIN_PAGE_SLOT,
    loader = loadAddonModule,
    baseUrl = addonServiceURL,
}: AddonMountProps) => {
    const { t } = useTranslation();
    const element = useRef<HTMLDivElement>(null);
    const lifecycle = useRef<Promise<void>>(Promise.resolve());
    const [failed, setFailed] = useState(false);
    const hostProps = useAddonHostProps(addon, app, tenant, slot);

    useEffect(() => {
        const domElement = element.current;
        if (!domElement) {
            return undefined;
        }
        let active = true;
        let mounted: { module: AddonModule; props: AddonHostProps } | null = null;
        setFailed(false);

        // Mounting waits until the previous app on this element has unmounted; both share one DOM node.
        const mounting = lifecycle.current.then(async () => {
            try {
                const module = await loader(addonEntryUrl(baseUrl, addon));
                const props: AddonHostProps = { ...hostProps, domElement };
                await bootstrapOnce(module, props);
                if (!active) {
                    return;
                }
                mounted = { module, props };
                await module.mount(props);
            } catch (error) {
                // eslint-disable-next-line no-console
                console.error(`Add-on ${addon.name}/${app.id} failed`, error);
                if (active) {
                    setFailed(true);
                }
            }
        });
        lifecycle.current = mounting;

        return () => {
            active = false;
            lifecycle.current = mounting.then(async () => {
                if (!mounted) {
                    return;
                }
                try {
                    await mounted.module.unmount(mounted.props);
                } catch (error) {
                    // eslint-disable-next-line no-console
                    console.error(`Add-on ${addon.name}/${app.id} failed to unmount`, error);
                }
            });
        };
    }, [addon, app.id, hostProps, loader, baseUrl]);

    return (
        <div className="addonMount" data-addon={addon.name} data-addon-app={app.id} data-addon-slot={slot}>
            {failed && <Alert type="error" showIcon role="alert" message={t('addons.page.loadError')} />}
            <div ref={element} />
        </div>
    );
};

export default AddonMount;
