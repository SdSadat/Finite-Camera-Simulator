import type * as THREE from 'three';

/** A single guided step within a module */
export interface ModuleStep {
  id: string;
  title: string;
  explanation: string;
  visibleParams: string[];
  visibleHelpers: string[];
  onEnter?: () => void;
  onExit?: () => void;
}

/** Module metadata */
export interface ModuleConfig {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  order: number;
}

/** Interface every module must implement */
export interface IModule {
  readonly config: ModuleConfig;
  readonly steps: ModuleStep[];
  activate(sceneManager: ISceneManager): void;
  deactivate(sceneManager: ISceneManager): void;
  update(dt: number): void;
}

/** Scene manipulation abstraction so modules don't touch Three.js directly */
export interface ISceneManager {
  addObject(id: string, obj: THREE.Object3D): void;
  removeObject(id: string): void;
  getObject(id: string): THREE.Object3D | undefined;
  setHelperVisibility(helperId: string, visible: boolean): void;
  getScene(): THREE.Scene;
}
