import './styles.css';
import { mount } from './ui/index.js';

mount(document.getElementById('app'));

// Install the app for offline use at the lane (issue #7). Production only:
// the dev server has no sw.js. Relative, so its scope is wherever the site
// is hosted (a GitHub Pages project subpath or an S3 bucket root).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => console.warn('Offline use is unavailable:', error));
}
