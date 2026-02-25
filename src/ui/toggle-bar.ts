import { store, type AppState } from '../state/store';

interface ToggleConfig {
  key: 'showProjectionRays' | 'showImagePlane' | 'showMatrixOverlay' | 'showAnnotations';
  label: string;
  shortcut: string;
}

const TOGGLES: ToggleConfig[] = [
  { key: 'showProjectionRays', label: 'Rays', shortcut: 'R' },
  { key: 'showImagePlane', label: 'Image Plane', shortcut: 'I' },
  { key: 'showMatrixOverlay', label: 'Matrices', shortcut: 'M' },
  { key: 'showAnnotations', label: 'Labels', shortcut: 'L' },
];

/**
 * Creates a horizontal toggle bar for enabling/disabling visual helpers.
 */
export function createToggleBar(): HTMLElement {
  const bar = document.createElement('div');
  bar.className = 'toggle-bar';

  for (const toggle of TOGGLES) {
    const btn = document.createElement('button');
    btn.className = 'toggle-btn active';
    btn.innerHTML = `<span class="toggle-label">${toggle.label}</span><span class="toggle-key">${toggle.shortcut}</span>`;
    btn.title = `Toggle ${toggle.label} (${toggle.shortcut})`;

    btn.addEventListener('click', () => {
      store.getState().toggleHelper(toggle.key);
    });

    // Subscribe to state
    store.subscribe(
      (s: AppState) => s[toggle.key],
      (visible: boolean) => {
        btn.classList.toggle('active', visible);
      },
    );

    bar.appendChild(btn);
  }

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    // Don't trigger when typing in an input
    if ((e.target as HTMLElement).tagName === 'INPUT') return;

    for (const toggle of TOGGLES) {
      if (e.key.toUpperCase() === toggle.shortcut) {
        store.getState().toggleHelper(toggle.key);
      }
    }
  });

  return bar;
}
