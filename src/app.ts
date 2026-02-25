import * as THREE from 'three';
import { SplitViewport } from './rendering/split-viewport';
import { SceneManager } from './rendering/scene-manager';
import { CameraRig } from './rendering/camera-rig';
import { ProjectionRayVisualizer } from './rendering/projection-rays';
import { ImagePlaneMesh } from './rendering/image-plane-mesh';
import { MatrixDisplay } from './ui/matrix-display';
import { createParameterPanel } from './ui/slider-factory';
import { createToggleBar } from './ui/toggle-bar';
import { createToolbar } from './ui/toolbar';
import { SceneInteraction } from './interaction/scene-interaction';
import { store } from './state/store';

/**
 * Main application orchestrator.
 * Wires the store to rendering and UI, manages the render loop.
 */
export class App {
  private splitViewport!: SplitViewport;
  readonly sceneManager!: SceneManager;
  private cameraRig!: CameraRig;
  private rayVisualizer!: ProjectionRayVisualizer;
  private imagePlaneMesh!: ImagePlaneMesh;
  private matrixDisplay!: MatrixDisplay;
  private sceneInteraction!: SceneInteraction;
  private unsubscribers: (() => void)[] = [];

  constructor(container: HTMLElement) {
    // Create viewport container
    const viewportContainer = document.createElement('div');
    viewportContainer.className = 'viewport-container';
    container.appendChild(viewportContainer);

    // Initialize rendering
    this.splitViewport = new SplitViewport(viewportContainer);
    this.sceneManager = new SceneManager(this.splitViewport.scene);

    // Camera rig (visual representation in 3D scene)
    this.cameraRig = new CameraRig();
    this.cameraRig.name = 'camera-rig';
    this.cameraRig.layers.set(1);
    this.splitViewport.scene.add(this.cameraRig);

    // Projection ray visualizer
    this.rayVisualizer = new ProjectionRayVisualizer(this.splitViewport.scene);

    // Image plane with render-to-texture
    this.imagePlaneMesh = new ImagePlaneMesh(this.splitViewport.scene);

    // Matrix display panel
    this.matrixDisplay = new MatrixDisplay();
    viewportContainer.appendChild(this.matrixDisplay.getElement());

    // Parameter panel
    const paramPanel = createParameterPanel(
      ['fx', 'fy', 'cx', 'cy', 'skew', 'pitch', 'yaw', 'roll', 'tx', 'ty', 'tz'],
      (key) => this.matrixDisplay.highlightParam(key),
      () => this.matrixDisplay.highlightParam(null),
    );
    viewportContainer.appendChild(paramPanel);

    // Toggle bar for helpers
    const toggleBar = createToggleBar();
    viewportContainer.appendChild(toggleBar);

    // Toolbar for object placement
    const toolbar = createToolbar();
    viewportContainer.appendChild(toolbar);

    // Scene interaction (select, drag, place, backprojection, tooltip)
    this.sceneInteraction = new SceneInteraction(
      this.splitViewport,
      this.sceneManager,
      viewportContainer,
      () => this.onCameraChanged(),
    );

    // Info overlay
    const infoOverlay = document.createElement('div');
    infoOverlay.className = 'info-overlay';
    infoOverlay.innerHTML = `
      <button class="info-close" aria-label="Close">&times;</button>
      <h3>Finite Camera</h3>
      <p>Interactive projective geometry sandbox. Drag sliders to adjust camera
      parameters. Orbit the 3D view with your mouse. Watch rays converge
      through the pinhole onto the image plane.</p>
      <p style="margin-top: 8px; font-size: 11px; color: var(--text-muted);">
      <b>Left:</b> 3D world &mdash; click objects to select &amp; drag, use toolbar to place new ones<br>
      <b>Right:</b> Camera output &mdash; click to cast backprojection rays (dbl-click to clear)</p>
    `;
    infoOverlay.querySelector('.info-close')!.addEventListener('click', () => {
      infoOverlay.remove();
    });
    viewportContainer.appendChild(infoOverlay);

    // Subscribe to store changes
    this.unsubscribers.push(
      store.subscribe(
        (s) => s.intrinsics,
        () => this.onCameraChanged(),
      ),
      store.subscribe(
        (s) => s.extrinsics,
        () => this.onCameraChanged(),
      ),
      store.subscribe(
        (s) => s.showProjectionRays,
        (visible) => this.rayVisualizer.setVisible(visible),
      ),
      store.subscribe(
        (s) => s.showImagePlane,
        (visible) => this.imagePlaneMesh.setVisible(visible),
      ),
      store.subscribe(
        (s) => s.showMatrixOverlay,
        (visible) => {
          this.matrixDisplay.getElement().style.display = visible ? '' : 'none';
        },
      ),
    );

    // Initial camera update
    this.onCameraChanged();

    // Start render loop
    this.animate();
  }

  private onCameraChanged(): void {
    const state = store.getState();
    const { intrinsics, extrinsics, imageWidth, imageHeight } = state;

    // Update virtual camera in renderer
    this.splitViewport.updateVirtualCamera(intrinsics, extrinsics, imageWidth, imageHeight);

    // Update camera rig visual
    this.cameraRig.update(intrinsics, extrinsics, imageWidth, imageHeight);

    // Update image plane geometry
    this.imagePlaneMesh.updateGeometry(intrinsics, extrinsics, imageWidth, imageHeight);

    // Update projection rays
    const sceneObjects = this.getSceneMeshes();
    this.rayVisualizer.update(sceneObjects, intrinsics, extrinsics, imageWidth, imageHeight);

    // Update matrix display
    this.matrixDisplay.update(intrinsics, extrinsics);
  }

  /**
   * Get meshes from the scene for ray visualization.
   */
  private getSceneMeshes(): THREE.Object3D[] {
    const meshes: THREE.Object3D[] = [];
    this.splitViewport.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && (obj.name.startsWith('default-') || obj.name.startsWith('user-'))) {
        meshes.push(obj);
      }
    });
    return meshes;
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);

    // Render image plane texture (off-screen pass) before the main render
    this.imagePlaneMesh.updateTexture(
      this.splitViewport.renderer,
      this.splitViewport.scene,
      this.splitViewport.virtualCamera,
    );

    // Main render (both viewports)
    this.splitViewport.render();
  };

  dispose(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.sceneInteraction.dispose();
    this.rayVisualizer.dispose();
    this.imagePlaneMesh.dispose();
    this.splitViewport.dispose();
  }
}
