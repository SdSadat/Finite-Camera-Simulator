import { store, type AppState } from '../state/store';

interface ToolConfig {
  mode: AppState['interactionMode'];
  label: string;
  icon: string;
  shortcut: string;
}

const TOOLS: ToolConfig[] = [
  { mode: 'select', label: 'Select', icon: '↖', shortcut: '1' },
  { mode: 'place-cube', label: 'Cube', icon: '▣', shortcut: '2' },
  { mode: 'place-sphere', label: 'Sphere', icon: '●', shortcut: '3' },
  { mode: 'place-point', label: 'Point', icon: '•', shortcut: '4' },
];

/**
 * Creates a toolbar for selecting the interaction mode (select, place objects).
 */
export function createToolbar(): HTMLElement {
  const toolbar = document.createElement('div');
  toolbar.className = 'toolbar';

  const title = document.createElement('div');
  title.className = 'toolbar-title';
  title.textContent = 'Tools';
  toolbar.appendChild(title);

  const buttons: HTMLButtonElement[] = [];

  for (const tool of TOOLS) {
    const btn = document.createElement('button');
    btn.className = 'toolbar-btn';
    btn.title = `${tool.label} (${tool.shortcut})`;
    btn.dataset.mode = tool.mode;
    btn.innerHTML =
      `<span class="toolbar-icon">${tool.icon}</span>` +
      `<span class="toolbar-label">${tool.label}</span>` +
      `<span class="toolbar-key">${tool.shortcut}</span>`;

    btn.addEventListener('click', () => {
      store.getState().setInteractionMode(tool.mode);
    });

    buttons.push(btn);
    toolbar.appendChild(btn);
  }

  // Delete selected button
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'toolbar-btn toolbar-btn-danger';
  deleteBtn.title = 'Delete Selected (Del)';
  deleteBtn.innerHTML =
    `<span class="toolbar-icon">✕</span>` +
    `<span class="toolbar-label">Delete</span>` +
    `<span class="toolbar-key">Del</span>`;
  deleteBtn.addEventListener('click', deleteSelected);
  toolbar.appendChild(deleteBtn);

  // Subscribe to interaction mode changes
  store.subscribe(
    (s) => s.interactionMode,
    (mode) => {
      buttons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
      });
    },
  );

  // Set initial active button
  buttons[0].classList.add('active');

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;

    for (const tool of TOOLS) {
      if (e.key === tool.shortcut) {
        store.getState().setInteractionMode(tool.mode);
        return;
      }
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      deleteSelected();
    }

    // Escape to return to select mode
    if (e.key === 'Escape') {
      store.getState().setInteractionMode('select');
    }
  });

  return toolbar;
}

function deleteSelected(): void {
  const state = store.getState();
  if (state.selectedObjectId && state.selectedObjectId.startsWith('user-')) {
    state.removeSceneObject(state.selectedObjectId);
    state.setSelectedObject(null);
  }
}
