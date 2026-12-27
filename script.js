import { initApp } from './web/app.js';

initApp();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(error => console.warn('离线缓存暂不可用', error));
  });
}
