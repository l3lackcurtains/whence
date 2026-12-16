import { render } from '@solidjs/web';
import { App } from './App';

render(() => <App />, document.getElementById('root')!);

// Register PWA service worker
if ('serviceWorker' in navigator) {
  import('virtual:pwa-register').then(({ registerSW }) => {
    registerSW({ immediate: false });
  }).catch(() => { /* not critical */ });
}
