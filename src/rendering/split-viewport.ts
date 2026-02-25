import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { CameraIntrinsics, CameraExtrinsics } from '../types';
import { eulerToRotationMatrix, getCameraCenter } from '../math/extrinsics';

const NEAR = 0.1;
const FAR = 1000;

/**
 * Manages a split-screen renderer:
 * - Left: orbit camera for exploring the 3D world
 * - Right: virtual pinhole camera view built from our K and [R|t]
 */
export class SplitViewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;

  // Left pane
  readonly orbitCamera: THREE.PerspectiveCamera;
  readonly orbitControls: OrbitControls;

  // Right pane — custom projection from our math
  readonly virtualCamera: THREE.Camera;

  private splitRatio = 0.55;
  private container: HTMLElement;
  private divider: HTMLElement;

  constructor(container: HTMLElement) {
    this.container = container;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setClearColor(0x1a1a2e);
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.autoClear = false;
    container.appendChild(this.renderer.domElement);

    // Scene
    this.scene = new THREE.Scene();

    // Orbit camera (left pane) — sees layers 0 (scene) + 1 (helpers)
    this.orbitCamera = new THREE.PerspectiveCamera(
      60,
      (container.clientWidth * this.splitRatio) / container.clientHeight,
      NEAR,
      FAR,
    );
    this.orbitCamera.position.set(8, 6, 8);
    this.orbitCamera.lookAt(0, 0, 0);
    this.orbitCamera.layers.enable(0);
    this.orbitCamera.layers.enable(1);

    // Orbit controls
    this.orbitControls = new OrbitControls(this.orbitCamera, this.renderer.domElement);
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.1;
    this.orbitControls.target.set(0, 0, 0);

    // Virtual camera (right pane) — only layer 0 (scene objects, no helpers)
    this.virtualCamera = new THREE.Camera();
    this.virtualCamera.matrixAutoUpdate = false;
    this.virtualCamera.layers.set(0);

    // Create the visual divider line
    this.divider = document.createElement('div');
    this.divider.className = 'viewport-divider';
    container.appendChild(this.divider);

    // Viewport labels
    this.createLabel('3D World View', 'left');
    this.createLabel('Camera Output', 'right');

    window.addEventListener('resize', this.resize);
    this.resize();
  }

  private createLabel(text: string, side: 'left' | 'right'): void {
    const label = document.createElement('div');
    label.className = `viewport-label viewport-label-${side}`;
    label.textContent = text;
    this.container.appendChild(label);
  }

  /**
   * Convert our intrinsic matrix K into a Three.js-compatible 4x4 projection matrix.
   *
   * Three.js clip space: x,y in [-1,1], z in [-1,1] (WebGL).
   *
   *     | 2*fx/w    2*s/w    -(2*cx/w - 1)                0                      |
   * M = |  0       2*fy/h   -(2*cy/h - 1)                0                      |
   *     |  0        0       -(far+near)/(far-near)  -2*far*near/(far-near) |
   *     |  0        0       -1                            0                      |
   */
  updateVirtualCamera(intrinsics: CameraIntrinsics, extrinsics: CameraExtrinsics, imageWidth: number, imageHeight: number): void {
    const { fx, fy, cx, cy, skew: s } = intrinsics;
    const w = imageWidth;
    const h = imageHeight;

    // Build projection matrix
    const proj = new THREE.Matrix4();
    proj.set(
      2 * fx / w,   2 * s / w,    -(2 * cx / w - 1),                   0,
      0,            2 * fy / h,   -(2 * cy / h - 1),                   0,
      0,            0,            -(FAR + NEAR) / (FAR - NEAR),         -2 * FAR * NEAR / (FAR - NEAR),
      0,            0,            -1,                                    0,
    );

    this.virtualCamera.projectionMatrix.copy(proj);
    this.virtualCamera.projectionMatrixInverse.copy(proj).invert();

    // Build view matrix (world-to-camera) from extrinsics
    const R = eulerToRotationMatrix(extrinsics.pitch, extrinsics.yaw, extrinsics.roll);
    const center = getCameraCenter(extrinsics);

    // Three.js camera looks down -Z in camera space.
    // Our convention: R and t define the world-to-camera transform.
    // The view matrix is the world-to-camera matrix.
    // Three.js matrixWorldInverse = view matrix
    // Three.js matrixWorld = inverse of view matrix = camera-to-world

    // View matrix (world-to-camera) = [R | t]
    // In 4x4 form:
    // | R  t |
    // | 0  1 |
    const viewMatrix = new THREE.Matrix4();
    viewMatrix.set(
      R[0], R[1], R[2], extrinsics.tx,
      R[3], R[4], R[5], extrinsics.ty,
      R[6], R[7], R[8], extrinsics.tz,
      0,    0,    0,    1,
    );

    this.virtualCamera.matrixWorldInverse.copy(viewMatrix);
    this.virtualCamera.matrixWorld.copy(viewMatrix).invert();

    // Also update the camera position for Three.js internal use
    this.virtualCamera.position.set(center.x, center.y, center.z);
  }

  getSplitRatio(): number {
    return this.splitRatio;
  }

  setSplitRatio(ratio: number): void {
    this.splitRatio = Math.max(0.2, Math.min(0.8, ratio));
    this.resize();
  }

  render(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const splitX = Math.floor(w * this.splitRatio);

    this.renderer.clear();
    this.renderer.setScissorTest(true);

    // Left viewport: orbit view
    this.renderer.setViewport(0, 0, splitX, h);
    this.renderer.setScissor(0, 0, splitX, h);
    this.orbitCamera.aspect = splitX / h;
    this.orbitCamera.updateProjectionMatrix();
    this.orbitControls.update();
    this.renderer.render(this.scene, this.orbitCamera);

    // Right viewport: virtual camera view
    this.renderer.setViewport(splitX, 0, w - splitX, h);
    this.renderer.setScissor(splitX, 0, w - splitX, h);
    this.renderer.render(this.scene, this.virtualCamera);

    this.renderer.setScissorTest(false);
  }

  resize = (): void => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h);

    // Update divider position
    const splitX = Math.floor(w * this.splitRatio);
    this.divider.style.left = `${splitX}px`;

    // Update labels
    const labels = this.container.querySelectorAll('.viewport-label');
    labels.forEach((label) => {
      const el = label as HTMLElement;
      if (el.classList.contains('viewport-label-left')) {
        el.style.left = `${splitX / 2}px`;
      } else {
        el.style.left = `${splitX + (w - splitX) / 2}px`;
      }
    });
  };

  dispose(): void {
    window.removeEventListener('resize', this.resize);
    this.orbitControls.dispose();
    this.renderer.dispose();
  }
}
