import './styles/global.css';
import { App } from './app';

const appContainer = document.getElementById('app');
if (!appContainer) {
  throw new Error('Could not find #app element');
}

new App(appContainer);
