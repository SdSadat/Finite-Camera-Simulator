import * as THREE from 'three';
import type { CameraIntrinsics, CameraExtrinsics, Mat3x4 } from '../types';
import { projectPoint } from '../math/projection';
import { getCameraCenter, eulerToRotationMatrix } from '../math/extrinsics';

interface RayTarget {
  worldPos: THREE.Vector3;
  color: number;
  label: string;
}

/**
 * Visualizes projection rays from 3D world points through the pinhole
 * to the image plane.
 */
export class ProjectionRayVisualizer {
  private group: THREE.Group;
  private rayLines: THREE.Line[] = [];
  private hitMarkers: THREE.Mesh[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'projection-rays';
    scene.add(this.group);
  }

  update(
    sceneObjects: THREE.Object3D[],
    intrinsics: CameraIntrinsics,
    extrinsics: CameraExtrinsics,
    P: Mat3x4,
    imageWidth: number,
    imageHeight: number,
  ): void {
    // Clear old rays
    this.clear();

    const center = getCameraCenter(extrinsics);
    const centerVec = new THREE.Vector3(center.x, center.y, center.z);
    const R = eulerToRotationMatrix(extrinsics.pitch, extrinsics.yaw, extrinsics.roll);

    // Collect key points from scene objects
    const targets: RayTarget[] = [];
    const colors = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0xa8e6cf, 0xdda0dd, 0x98d8c8];
    let colorIdx = 0;

    for (const obj of sceneObjects) {
      if (!obj.visible) continue;
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        targets.push({
          worldPos: new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld),
          color: colors[colorIdx % colors.length],
          label: obj.name || `obj-${colorIdx}`,
        });
        colorIdx++;
      }
    }

    // For each target, draw ray from world point through camera center to image plane
    const focalDisplay = 1.0;
    const planeW = (imageWidth / intrinsics.fx) * focalDisplay;
    const planeH = (imageHeight / intrinsics.fy) * focalDisplay;

    for (const target of targets) {
      const { point, depth } = projectPoint(P, {
        x: target.worldPos.x,
        y: target.worldPos.y,
        z: target.worldPos.z,
      });

      // Skip if behind camera
      if (depth <= 0) continue;

      // Check if within image bounds
      if (point.u < 0 || point.u > imageWidth || point.v < 0 || point.v > imageHeight) continue;

      // Compute image plane hit point in world coordinates
      const nx = (point.u / imageWidth - 0.5) * planeW;
      const ny = -(point.v / imageHeight - 0.5) * planeH;

      // Image plane hit in world space
      const hitWorld = new THREE.Vector3(
        center.x + R[0] * nx + R[3] * ny + R[6] * focalDisplay,
        center.y + R[1] * nx + R[4] * ny + R[7] * focalDisplay,
        center.z + R[2] * nx + R[5] * ny + R[8] * focalDisplay,
      );

      // Ray from world point to camera center
      const lineMat = new THREE.LineBasicMaterial({
        color: target.color,
        transparent: true,
        opacity: 0.6,
      });

      // Line: world point -> camera center -> image plane hit
      const points = [target.worldPos, centerVec.clone(), hitWorld];
      const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.Line(lineGeo, lineMat);
      line.layers.set(1);
      this.group.add(line);
      this.rayLines.push(line);

      // Hit marker on image plane
      const markerGeo = new THREE.SphereGeometry(0.04, 8, 8);
      const markerMat = new THREE.MeshBasicMaterial({ color: target.color });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.copy(hitWorld);
      marker.layers.set(1);
      this.group.add(marker);
      this.hitMarkers.push(marker);
    }
  }

  clear(): void {
    for (const line of this.rayLines) {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
      this.group.remove(line);
    }
    for (const marker of this.hitMarkers) {
      marker.geometry.dispose();
      (marker.material as THREE.Material).dispose();
      this.group.remove(marker);
    }
    this.rayLines = [];
    this.hitMarkers = [];
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.group);
  }
}
