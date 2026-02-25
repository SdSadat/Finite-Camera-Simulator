import { createStore } from 'zustand/vanilla';
import { subscribeWithSelector } from 'zustand/middleware';
import type { CameraIntrinsics, CameraExtrinsics, DistortionParams, SceneObject } from '../types';

export interface AppState {
  // Camera model
  intrinsics: CameraIntrinsics;
  extrinsics: CameraExtrinsics;
  distortion: DistortionParams;
  imageWidth: number;
  imageHeight: number;

  // Scene
  sceneObjects: SceneObject[];
  selectedObjectId: string | null;

  // Module navigation
  activeModuleId: string;
  activeStepIndex: number;

  // UI toggles
  showMatrixOverlay: boolean;
  showProjectionRays: boolean;
  showImagePlane: boolean;
  showAnnotations: boolean;
  splitViewRatio: number;

  // Interaction
  interactionMode: 'select' | 'place-cube' | 'place-sphere' | 'place-point';

  // Actions
  setIntrinsicParam: (key: keyof CameraIntrinsics, value: number) => void;
  setExtrinsicParam: (key: keyof CameraExtrinsics, value: number) => void;
  setDistortionParam: (key: keyof DistortionParams, value: number) => void;
  addSceneObject: (obj: SceneObject) => void;
  removeSceneObject: (id: string) => void;
  setSelectedObject: (id: string | null) => void;
  setInteractionMode: (mode: AppState['interactionMode']) => void;
  setActiveModule: (moduleId: string) => void;
  setActiveStep: (stepIndex: number) => void;
  toggleHelper: (key: 'showMatrixOverlay' | 'showProjectionRays' | 'showImagePlane' | 'showAnnotations') => void;
  resetToDefaults: () => void;
}

export const DEFAULT_INTRINSICS: CameraIntrinsics = {
  fx: 500, fy: 500, cx: 320, cy: 240, skew: 0,
};

export const DEFAULT_EXTRINSICS: CameraExtrinsics = {
  pitch: -15, yaw: 0, roll: 0, tx: 0, ty: 2, tz: -6,
};

export const DEFAULT_DISTORTION: DistortionParams = {
  k1: 0, k2: 0, k3: 0, p1: 0, p2: 0,
};

export const store = createStore<AppState>()(
  subscribeWithSelector((set) => ({
    intrinsics: { ...DEFAULT_INTRINSICS },
    extrinsics: { ...DEFAULT_EXTRINSICS },
    distortion: { ...DEFAULT_DISTORTION },
    imageWidth: 640,
    imageHeight: 480,

    sceneObjects: [],
    selectedObjectId: null,

    activeModuleId: '01-basic-projection',
    activeStepIndex: 0,

    showMatrixOverlay: true,
    showProjectionRays: true,
    showImagePlane: true,
    showAnnotations: true,
    splitViewRatio: 0.55,

    interactionMode: 'select' as const,

    setIntrinsicParam: (key, value) =>
      set((s) => ({ intrinsics: { ...s.intrinsics, [key]: value } })),

    setExtrinsicParam: (key, value) =>
      set((s) => ({ extrinsics: { ...s.extrinsics, [key]: value } })),

    setDistortionParam: (key, value) =>
      set((s) => ({ distortion: { ...s.distortion, [key]: value } })),

    addSceneObject: (obj) =>
      set((s) => ({ sceneObjects: [...s.sceneObjects, obj] })),

    removeSceneObject: (id) =>
      set((s) => ({ sceneObjects: s.sceneObjects.filter((o) => o.id !== id) })),

    setSelectedObject: (id) =>
      set({ selectedObjectId: id }),

    setInteractionMode: (mode) =>
      set({ interactionMode: mode }),

    setActiveModule: (moduleId) =>
      set({ activeModuleId: moduleId, activeStepIndex: 0 }),

    setActiveStep: (stepIndex) =>
      set({ activeStepIndex: stepIndex }),

    toggleHelper: (key) =>
      set((s) => ({ [key]: !s[key] })),

    resetToDefaults: () =>
      set({
        intrinsics: { ...DEFAULT_INTRINSICS },
        extrinsics: { ...DEFAULT_EXTRINSICS },
        distortion: { ...DEFAULT_DISTORTION },
      }),
  })),
);
