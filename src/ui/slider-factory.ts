import { store } from '../state/store';
import type { CameraIntrinsics, CameraExtrinsics } from '../types';

export interface SliderConfig {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
  tooltip: string;
  group: 'intrinsic' | 'extrinsic' | 'distortion';
}

export const SLIDER_CONFIGS: Record<string, SliderConfig> = {
  fx: {
    key: 'fx', label: 'Focal Length X (fx)', min: 50, max: 2000, step: 1,
    defaultValue: 500, unit: 'px', group: 'intrinsic',
    tooltip: 'Horizontal focal length in pixels. Controls horizontal field of view.',
  },
  fy: {
    key: 'fy', label: 'Focal Length Y (fy)', min: 50, max: 2000, step: 1,
    defaultValue: 500, unit: 'px', group: 'intrinsic',
    tooltip: 'Vertical focal length. Usually equal to fx for square pixels.',
  },
  cx: {
    key: 'cx', label: 'Principal Point X (cx)', min: 0, max: 640, step: 1,
    defaultValue: 320, unit: 'px', group: 'intrinsic',
    tooltip: 'X-coordinate where optical axis meets the image plane.',
  },
  cy: {
    key: 'cy', label: 'Principal Point Y (cy)', min: 0, max: 480, step: 1,
    defaultValue: 240, unit: 'px', group: 'intrinsic',
    tooltip: 'Y-coordinate where optical axis meets the image plane.',
  },
  skew: {
    key: 'skew', label: 'Skew (s)', min: -100, max: 100, step: 0.1,
    defaultValue: 0, group: 'intrinsic',
    tooltip: 'Skew coefficient. Non-zero when pixel axes are not perpendicular.',
  },
  pitch: {
    key: 'pitch', label: 'Pitch (X rotation)', min: -90, max: 90, step: 0.5,
    defaultValue: -15, unit: 'deg', group: 'extrinsic',
    tooltip: 'Rotation about the camera X-axis. Tilts the camera up/down.',
  },
  yaw: {
    key: 'yaw', label: 'Yaw (Y rotation)', min: -180, max: 180, step: 0.5,
    defaultValue: 0, unit: 'deg', group: 'extrinsic',
    tooltip: 'Rotation about the Y-axis. Pans the camera left/right.',
  },
  roll: {
    key: 'roll', label: 'Roll (Z rotation)', min: -180, max: 180, step: 0.5,
    defaultValue: 0, unit: 'deg', group: 'extrinsic',
    tooltip: 'Rotation about the Z-axis. Tilts the camera sideways.',
  },
  tx: {
    key: 'tx', label: 'Translation X', min: -10, max: 10, step: 0.05,
    defaultValue: 0, group: 'extrinsic',
    tooltip: 'Camera X position in world coordinates.',
  },
  ty: {
    key: 'ty', label: 'Translation Y', min: -10, max: 10, step: 0.05,
    defaultValue: 2, group: 'extrinsic',
    tooltip: 'Camera Y position (height).',
  },
  tz: {
    key: 'tz', label: 'Translation Z', min: -15, max: 15, step: 0.05,
    defaultValue: -6, group: 'extrinsic',
    tooltip: 'Camera Z position (depth).',
  },
};

type ParamCallback = (key: string, value: number) => void;

/**
 * Creates a slider DOM element bound to the store.
 */
export function createSlider(
  config: SliderConfig,
  onDragStart?: ParamCallback,
  onDragEnd?: ParamCallback,
): HTMLElement {
  const container = document.createElement('div');
  container.className = 'slider-group';
  container.title = config.tooltip;

  const label = document.createElement('div');
  label.className = 'slider-label';

  const nameSpan = document.createElement('span');
  nameSpan.className = 'slider-label-name';
  nameSpan.textContent = config.label;

  const valueSpan = document.createElement('span');
  valueSpan.className = 'slider-label-value';

  label.appendChild(nameSpan);
  label.appendChild(valueSpan);

  const input = document.createElement('input');
  input.type = 'range';
  input.className = `slider-input ${config.group}`;
  input.min = String(config.min);
  input.max = String(config.max);
  input.step = String(config.step);

  // Get initial value from store
  const state = store.getState();
  let currentValue: number;
  if (config.group === 'intrinsic') {
    currentValue = state.intrinsics[config.key as keyof CameraIntrinsics];
  } else if (config.group === 'extrinsic') {
    currentValue = state.extrinsics[config.key as keyof CameraExtrinsics];
  } else {
    currentValue = config.defaultValue;
  }
  input.value = String(currentValue);
  valueSpan.textContent = formatValue(currentValue, config);

  input.addEventListener('input', () => {
    const value = parseFloat(input.value);
    valueSpan.textContent = formatValue(value, config);

    if (config.group === 'intrinsic') {
      store.getState().setIntrinsicParam(config.key as keyof CameraIntrinsics, value);
    } else if (config.group === 'extrinsic') {
      store.getState().setExtrinsicParam(config.key as keyof CameraExtrinsics, value);
    }
  });

  input.addEventListener('mousedown', () => {
    onDragStart?.(config.key, parseFloat(input.value));
  });

  input.addEventListener('mouseup', () => {
    onDragEnd?.(config.key, parseFloat(input.value));
  });

  // Subscribe to store updates to sync slider
  if (config.group === 'intrinsic') {
    store.subscribe(
      (s) => s.intrinsics[config.key as keyof CameraIntrinsics],
      (value) => {
        input.value = String(value);
        valueSpan.textContent = formatValue(value, config);
      },
    );
  } else if (config.group === 'extrinsic') {
    store.subscribe(
      (s) => s.extrinsics[config.key as keyof CameraExtrinsics],
      (value) => {
        input.value = String(value);
        valueSpan.textContent = formatValue(value, config);
      },
    );
  }

  container.appendChild(label);
  container.appendChild(input);
  return container;
}

/**
 * Makes a panel draggable by its title bar handle.
 */
function makeDraggable(panel: HTMLElement, handle: HTMLElement): void {
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;

  const onPointerMove = (e: PointerEvent) => {
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    panel.style.left = `${startLeft + dx}px`;
    panel.style.top = `${startTop + dy}px`;
    // Clear right/bottom anchors so left/top take effect
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
  };

  const onPointerUp = () => {
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
  };

  handle.addEventListener('pointerdown', (e: PointerEvent) => {
    // Only drag from the title area, not from child elements like buttons
    if (e.target !== handle) return;
    e.preventDefault();
    startX = e.clientX;
    startY = e.clientY;
    const rect = panel.getBoundingClientRect();
    const parentRect = panel.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
    startLeft = rect.left - parentRect.left;
    startTop = rect.top - parentRect.top;
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
  });
}

function formatValue(value: number, config: SliderConfig): string {
  const decimals = config.step < 1 ? 1 : 0;
  const formatted = value.toFixed(decimals);
  return config.unit ? `${formatted} ${config.unit}` : formatted;
}

/**
 * Creates a full parameter panel with grouped sliders.
 */
export function createParameterPanel(
  paramKeys: string[],
  onDragStart?: ParamCallback,
  onDragEnd?: ParamCallback,
): HTMLElement {
  const panel = document.createElement('div');
  panel.className = 'panel panel-flex';
  panel.style.bottom = '60px';
  panel.style.right = '12px';
  panel.style.maxHeight = '50vh';

  const title = document.createElement('div');
  title.className = 'panel-title panel-drag-handle';
  title.textContent = 'Camera Parameters';
  panel.appendChild(title);

  makeDraggable(panel, title);

  // Scrollable content area below the fixed title
  const scrollArea = document.createElement('div');
  scrollArea.className = 'panel-scroll';
  panel.appendChild(scrollArea);

  // Group sliders
  const groups: Record<string, SliderConfig[]> = {};
  for (const key of paramKeys) {
    const config = SLIDER_CONFIGS[key];
    if (!config) continue;
    if (!groups[config.group]) groups[config.group] = [];
    groups[config.group].push(config);
  }

  const groupLabels: Record<string, string> = {
    intrinsic: 'Intrinsic Parameters',
    extrinsic: 'Extrinsic Parameters',
    distortion: 'Distortion',
  };

  for (const [group, configs] of Object.entries(groups)) {
    const groupHeader = document.createElement('div');
    groupHeader.style.fontSize = '10px';
    groupHeader.style.fontWeight = '700';
    groupHeader.style.letterSpacing = '0.5px';
    groupHeader.style.textTransform = 'uppercase';
    groupHeader.style.color = group === 'intrinsic' ? 'var(--accent-blue)' : 'var(--accent-green)';
    groupHeader.style.marginTop = '12px';
    groupHeader.style.marginBottom = '8px';
    groupHeader.textContent = groupLabels[group] || group;
    scrollArea.appendChild(groupHeader);

    for (const config of configs) {
      scrollArea.appendChild(createSlider(config, onDragStart, onDragEnd));
    }
  }

  // Reset button
  const resetBtn = document.createElement('button');
  resetBtn.textContent = 'Reset Defaults';
  resetBtn.style.cssText = `
    width: 100%; margin-top: 16px; padding: 8px;
    background: var(--border-color); border: none; border-radius: 4px;
    color: var(--text-secondary); font-size: 11px; font-weight: 600;
    cursor: pointer; transition: background 0.2s;
  `;
  resetBtn.addEventListener('mouseenter', () => {
    resetBtn.style.background = 'var(--bg-panel-hover)';
  });
  resetBtn.addEventListener('mouseleave', () => {
    resetBtn.style.background = 'var(--border-color)';
  });
  resetBtn.addEventListener('click', () => {
    store.getState().resetToDefaults();
  });
  scrollArea.appendChild(resetBtn);

  return panel;
}
