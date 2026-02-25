import * as THREE from 'three';
import type { SplitViewport } from '../rendering/split-viewport';
import type { SceneManager } from '../rendering/scene-manager';
import { store } from '../state/store';
import { backprojectRay, projectToScreen } from '../math/projection';

const MAX_BACKPROJ_RAYS = 10;

/**
 * Handles all canvas interactions:
 * - Left viewport: select, drag, and place objects
 * - Right viewport: click for backprojection rays
 * - Hover: coordinate tooltip
 */
export class SceneInteraction {
  private raycaster = new THREE.Raycaster();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private dragOffset = new THREE.Vector3();
  private isDragging = false;
  private selectedObject: THREE.Object3D | null = null;
  private selectionOutline: THREE.LineSegments | null = null;

  // Backprojection ray visualization
  private backprojGroup: THREE.Group;
  private backprojRayCount = 0;

  // Tooltip
  private tooltip: HTMLElement;

  private objectCounter = 0;
  private canvas: HTMLElement;
  private viewport: SplitViewport;
  private sceneManager: SceneManager;
  private onSceneChanged: () => void;

  constructor(
    viewport: SplitViewport,
    sceneManager: SceneManager,
    container: HTMLElement,
    onSceneChanged: () => void,
  ) {
    this.viewport = viewport;
    this.sceneManager = sceneManager;
    this.onSceneChanged = onSceneChanged;
    // Backprojection group
    this.backprojGroup = new THREE.Group();
    this.backprojGroup.name = 'backprojection-rays';
    this.viewport.scene.add(this.backprojGroup);

    // Tooltip element
    this.tooltip = document.createElement('div');
    this.tooltip.className = 'coord-tooltip';
    this.tooltip.style.display = 'none';
    container.appendChild(this.tooltip);

    this.canvas = this.viewport.renderer.domElement;
    this.setupEvents();
  }

  private setupEvents(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('dblclick', this.onDoubleClick);
  }

  /** Convert client coords to NDC for the left viewport, or null if outside. */
  private getLeftNDC(event: PointerEvent | MouseEvent): THREE.Vector2 | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const splitX = rect.width * this.viewport.getSplitRatio();

    if (x >= splitX) return null;

    return new THREE.Vector2(
      (x / splitX) * 2 - 1,
      -(y / rect.height) * 2 + 1,
    );
  }

  /** Convert client coords to image pixel coordinates in the right viewport, or null. */
  private getRightImageCoords(event: PointerEvent | MouseEvent): { u: number; v: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const splitX = rect.width * this.viewport.getSplitRatio();

    if (x < splitX) return null;

    const state = store.getState();
    const rightWidth = rect.width - splitX;
    const u = ((x - splitX) / rightWidth) * state.imageWidth;
    const v = (y / rect.height) * state.imageHeight;

    return { u, v };
  }

  /** Get all meshes that can be selected/dragged. */
  private getDraggableObjects(): THREE.Object3D[] {
    const objects: THREE.Object3D[] = [];
    this.viewport.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && (obj.name.startsWith('default-') || obj.name.startsWith('user-'))) {
        objects.push(obj);
      }
    });
    return objects;
  }

  private onPointerDown = (event: PointerEvent): void => {
    const leftNDC = this.getLeftNDC(event);
    if (leftNDC) {
      this.handleLeftClick(leftNDC);
      return;
    }

    const imageCoords = this.getRightImageCoords(event);
    if (imageCoords) {
      this.handleRightClick(imageCoords);
    }
  };

  private handleLeftClick(ndc: THREE.Vector2): void {
    const mode = store.getState().interactionMode;

    if (mode === 'select') {
      this.raycaster.setFromCamera(ndc, this.viewport.orbitCamera);
      const draggables = this.getDraggableObjects();
      const intersects = this.raycaster.intersectObjects(draggables, false);

      if (intersects.length > 0) {
        const obj = intersects[0].object;
        this.selectObject(obj);

        // Start dragging on the XZ plane at the object's Y height
        this.isDragging = true;
        this.dragPlane.constant = -obj.position.y;
        const hitPoint = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPoint)) {
          this.dragOffset.copy(obj.position).sub(hitPoint);
        }

        this.viewport.orbitControls.enabled = false;
      } else {
        this.deselectObject();
      }
    } else {
      // Placement mode: raycast to ground plane
      this.raycaster.setFromCamera(ndc, this.viewport.orbitCamera);
      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hitPoint = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        this.placeObject(mode, hitPoint);
      }
    }
  }

  private handleRightClick(imageCoords: { u: number; v: number }): void {
    const state = store.getState();
    const ray = backprojectRay(state.intrinsics, state.extrinsics, imageCoords, state.imageHeight);
    this.addBackprojectionRay(ray);
  }

  private addBackprojectionRay(ray: { origin: { x: number; y: number; z: number }; direction: { x: number; y: number; z: number } }): void {
    // Remove oldest if at max capacity
    if (this.backprojRayCount >= MAX_BACKPROJ_RAYS) {
      // Remove the first two children (line + marker)
      for (let i = 0; i < 2 && this.backprojGroup.children.length > 0; i++) {
        const child = this.backprojGroup.children[0];
        if (child instanceof THREE.Line || child instanceof THREE.Mesh) {
          child.geometry?.dispose();
          if (child.material instanceof THREE.Material) child.material.dispose();
        }
        this.backprojGroup.remove(child);
      }
      this.backprojRayCount--;
    }

    const origin = new THREE.Vector3(ray.origin.x, ray.origin.y, ray.origin.z);
    const dir = new THREE.Vector3(ray.direction.x, ray.direction.y, ray.direction.z);
    const farPoint = origin.clone().add(dir.clone().multiplyScalar(50));

    // Hue varies by ray index for visual distinction
    const hue = (this.backprojRayCount * 0.15) % 1;
    const color = new THREE.Color().setHSL(hue, 0.9, 0.6);

    // Ray line
    const lineGeo = new THREE.BufferGeometry().setFromPoints([origin, farPoint]);
    const lineMat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.8,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    line.layers.set(1);
    this.backprojGroup.add(line);

    // Origin marker
    const markerGeo = new THREE.SphereGeometry(0.06, 10, 10);
    const markerMat = new THREE.MeshBasicMaterial({ color });
    const marker = new THREE.Mesh(markerGeo, markerMat);
    marker.position.copy(origin);
    marker.layers.set(1);
    this.backprojGroup.add(marker);

    this.backprojRayCount++;
  }

  private clearBackprojectionRays(): void {
    while (this.backprojGroup.children.length > 0) {
      const child = this.backprojGroup.children[0];
      if (child instanceof THREE.Line || child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        if (child.material instanceof THREE.Material) child.material.dispose();
      }
      this.backprojGroup.remove(child);
    }
    this.backprojRayCount = 0;
  }

  private selectObject(obj: THREE.Object3D): void {
    this.deselectObject();
    this.selectedObject = obj;
    store.getState().setSelectedObject(obj.name);

    // Add yellow selection outline
    if (obj instanceof THREE.Mesh) {
      const edges = new THREE.EdgesGeometry(obj.geometry);
      const lineMat = new THREE.LineBasicMaterial({ color: 0xffdd44 });
      this.selectionOutline = new THREE.LineSegments(edges, lineMat);
      obj.add(this.selectionOutline);
    }
  }

  private deselectObject(): void {
    if (this.selectionOutline && this.selectedObject) {
      this.selectedObject.remove(this.selectionOutline);
      this.selectionOutline.geometry.dispose();
      (this.selectionOutline.material as THREE.Material).dispose();
      this.selectionOutline = null;
    }
    this.selectedObject = null;
    store.getState().setSelectedObject(null);
  }

  private placeObject(mode: string, position: THREE.Vector3): void {
    this.objectCounter++;
    const id = `user-${mode.replace('place-', '')}-${this.objectCounter}`;

    let mesh: THREE.Mesh;
    const hue = Math.random();

    switch (mode) {
      case 'place-cube': {
        const geo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
        const mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color().setHSL(hue, 0.7, 0.6),
          emissive: new THREE.Color().setHSL(hue, 0.3, 0.1),
          emissiveIntensity: 0.08,
        });
        mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(position.x, 0.4, position.z);
        break;
      }
      case 'place-sphere': {
        const geo = new THREE.SphereGeometry(0.4, 32, 32);
        const mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color().setHSL(hue, 0.7, 0.6),
          emissive: new THREE.Color().setHSL(hue, 0.3, 0.1),
          emissiveIntensity: 0.08,
        });
        mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(position.x, 0.4, position.z);
        break;
      }
      case 'place-point': {
        const geo = new THREE.SphereGeometry(0.1, 16, 16);
        const mat = new THREE.MeshStandardMaterial({
          color: 0xffdd44,
          emissive: 0xffdd44,
          emissiveIntensity: 0.3,
        });
        mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(position.x, 0.1, position.z);
        break;
      }
      default:
        return;
    }

    mesh.name = id;
    this.sceneManager.addObject(id, mesh);
    this.onSceneChanged();

    // Switch back to select mode after placing
    store.getState().setInteractionMode('select');
  }

  private onPointerMove = (event: PointerEvent): void => {
    // Handle dragging
    if (this.isDragging && this.selectedObject) {
      const leftNDC = this.getLeftNDC(event);
      if (!leftNDC) return;

      this.raycaster.setFromCamera(leftNDC, this.viewport.orbitCamera);
      const hitPoint = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.dragPlane, hitPoint)) {
        this.selectedObject.position.x = hitPoint.x + this.dragOffset.x;
        this.selectedObject.position.z = hitPoint.z + this.dragOffset.z;
        this.onSceneChanged();
      }
      return;
    }

    // Update cursor and tooltip
    this.updateCursor(event);
    this.updateTooltip(event);
  };

  private updateCursor(event: PointerEvent | MouseEvent): void {
    const mode = store.getState().interactionMode;
    const leftNDC = this.getLeftNDC(event);

    if (mode !== 'select') {
      this.canvas.style.cursor = leftNDC ? 'crosshair' : 'default';
      return;
    }

    if (!leftNDC) {
      // Right viewport
      this.canvas.style.cursor = 'crosshair';
      return;
    }

    // Check if hovering over a draggable object
    this.raycaster.setFromCamera(leftNDC, this.viewport.orbitCamera);
    const draggables = this.getDraggableObjects();
    const intersects = this.raycaster.intersectObjects(draggables, false);
    this.canvas.style.cursor = intersects.length > 0 ? 'grab' : 'default';
  }

  private updateTooltip(event: PointerEvent | MouseEvent): void {
    const leftNDC = this.getLeftNDC(event);
    if (!leftNDC) {
      this.tooltip.style.display = 'none';
      return;
    }

    this.raycaster.setFromCamera(leftNDC, this.viewport.orbitCamera);
    const draggables = this.getDraggableObjects();
    const intersects = this.raycaster.intersectObjects(draggables, false);

    if (intersects.length > 0) {
      const obj = intersects[0].object;
      const pos = obj.position;

      // Compute projected 2D coords (screen-matching)
      const state = store.getState();
      const screen = projectToScreen(
        state.intrinsics, state.extrinsics,
        { x: pos.x, y: pos.y, z: pos.z },
        state.imageWidth, state.imageHeight,
      );

      const inFront = screen !== null;
      const statusText = !inFront ? ' [behind/outside]' : '';
      const name = obj.name.replace('default-', '').replace('user-', '');
      const u2d = screen ? screen.u.toFixed(1) : '—';
      const v2d = screen ? screen.v.toFixed(1) : '—';

      this.tooltip.innerHTML =
        `<div class="tooltip-name">${name}</div>` +
        `<div class="tooltip-row">3D: (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})</div>` +
        `<div class="tooltip-row${!inFront ? ' tooltip-dim' : ''}">2D: (${u2d}, ${v2d})${statusText}</div>`;

      const rect = this.canvas.getBoundingClientRect();
      this.tooltip.style.display = 'block';
      this.tooltip.style.left = `${event.clientX - rect.left + 16}px`;
      this.tooltip.style.top = `${event.clientY - rect.top - 10}px`;
    } else {
      this.tooltip.style.display = 'none';
    }
  }

  private onPointerUp = (): void => {
    if (this.isDragging) {
      this.isDragging = false;
      this.viewport.orbitControls.enabled = true;
    }
  };

  private onDoubleClick = (event: MouseEvent): void => {
    // Double click on right viewport clears backprojection rays
    const imageCoords = this.getRightImageCoords(event);
    if (imageCoords) {
      this.clearBackprojectionRays();
    }

    // Double click on left viewport to deselect
    const leftNDC = this.getLeftNDC(event);
    if (leftNDC) {
      this.deselectObject();
    }
  };

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('dblclick', this.onDoubleClick);

    this.deselectObject();
    this.clearBackprojectionRays();
    this.viewport.scene.remove(this.backprojGroup);

    if (this.tooltip.parentElement) {
      this.tooltip.parentElement.removeChild(this.tooltip);
    }
  }
}
