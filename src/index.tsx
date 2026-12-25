import 'react-app-polyfill/stable';
// React 19 removed ReactDOM.render/unmountComponentAtNode, which antd v5's static
// message/notification/Modal APIs rely on. Without this official patch those static
// calls silently no-op (toasts/alerts never appear). Must run before any antd usage.
import '@ant-design/v5-patch-for-react-19';
import { createRoot, type Root } from 'react-dom/client';
import { AdminApp } from './AdminApp';
import { initObservability } from './observability/initObservability';
import { installAdminTabLogoutListener } from './api/auth/logout';
import { installAddonShared } from './addons/addonShared';
import { installScrollActivity } from './utils/scrollActivity';

installScrollActivity(document);

// OBS-P8 (ORISO-Helm#62): start Real User Monitoring (Core Web Vitals) export
// to SigNoz as early as possible, before the app renders.
initObservability();
installAddonShared();

declare global {
    interface Window {
        orisoAdminRoot?: Root;
    }
}

const container = document.getElementById('root');
if (!container) {
    throw new Error('Application root element not found');
}

const root = window.orisoAdminRoot ?? createRoot(container);
window.orisoAdminRoot = root;
installAdminTabLogoutListener();
root.render(<AdminApp />);
