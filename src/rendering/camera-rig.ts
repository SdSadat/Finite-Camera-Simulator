import * as THREE from 'three';
import type { CameraIntrinsics, CameraExtrinsics } from '../types';
import { getCameraCenter, eulerToRotationMatrix } from '../math/extrinsics';

/**
 * Visual representation of the pinhole camera in the 3D scene.
 * Shows: frustum wireframe, image plane quad, pinhole marker, camera axes.
 */
export class CameraRig extends THREE.Group {
  private frustumLines: THREE.LineSegments;
  private imagePlaneMesh: THREE.Mesh;
  private pinholeMarker: THREE.Mesh;
  private cameraAxes: THREE.Group;

  // Scaling factor to make the camera visible in the scene
  private readonly displayScale = 1.0;

  constructor() {
    super();

    // Frustum wireframe
    const frustumGeo = new THREE.BufferGeometry();
    const frustumPositions = new Float32Array(8 * 3); // 8 line segments * 2 endpoints * 3 coords — we'll use 24 vertices
    frustumGeo.setAttribute('position', new THREE.BufferAttribute(frustumPositions, 3));
    // 4 lines from pinhole to corners + 4 lines forming the image plane rectangle
    const indices = [
      // Lines from pinhole (0) to image plane corners (1,2,3,4)
      0, 1, 0, 2, 0, 3, 0, 4,
      // Image plane rectangle edges
      1, 2, 2, 3, 3, 4, 4, 1,
    ];
    frustumGeo.setIndex(indices);
    const frustumMat = new THREE.LineBasicMaterial({ color: 0xffdd44, linewidth: 2 });
    this.frustumLines = new THREE.LineSegments(frustumGeo, frustumMat);
    this.frustumLines.layers.set(1);
    this.add(this.frustumLines);

    // Image plane as semi-transparent quad (wireframe outline only — textured quad is separate)
    const planeMat = new THREE.MeshBasicMaterial({
      color: 0x4488ff,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.imagePlaneMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), planeMat);
    this.imagePlaneMesh.layers.set(1);
    this.add(this.imagePlaneMesh);

    // Pinhole marker (small sphere at camera center)
    const pinholeMat = new THREE.MeshBasicMaterial({ color: 0xffdd44 });
    this.pinholeMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 16, 16),
      pinholeMat,
    );
    this.pinholeMarker.layers.set(1);
    this.add(this.pinholeMarker);

    // Camera coordinate axes
    this.cameraAxes = new THREE.Group();
    const axisLen = 0.5;
    const xAxis = this.createAxisLine(0xff4444, axisLen);
    const yAxis = this.createAxisLine(0x44ff44, axisLen);
    const zAxis = this.createAxisLine(0x4444ff, axisLen);
    yAxis.rotation.z = Math.PI / 2;
    zAxis.rotation.y = -Math.PI / 2;
    this.cameraAxes.add(xAxis, yAxis, zAxis);
    this.cameraAxes.layers.set(1);
    xAxis.layers.set(1);
    yAxis.layers.set(1);
    zAxis.layers.set(1);
    this.add(this.cameraAxes);
  }

  private createAxisLine(color: number, length: number): THREE.Line {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(length, 0, 0),
    ]);
    return new THREE.Line(geo, new THREE.LineBasicMaterial({ color }));
  }

  /**
   * Update the camera rig geometry based on current camera parameters.
   */
  update(
    intrinsics: CameraIntrinsics,
    extrinsics: CameraExtrinsics,
    imageWidth: number,
    imageHeight: number,
  ): void {
    const center = getCameraCenter(extrinsics);
    const R = eulerToRotationMatrix(extrinsics.pitch, extrinsics.yaw, extrinsics.roll);

    // Camera center position
    this.pinholeMarker.position.set(center.x, center.y, center.z);
    this.cameraAxes.position.set(center.x, center.y, center.z);

    // Set camera axes orientation from R^T (camera-to-world)
    const rotMatrix = new THREE.Matrix4().set(
      R[0], R[3], R[6], 0,
      R[1], R[4], R[7], 0,
      R[2], R[5], R[8], 0,
      0, 0, 0, 1,
    );
    // R^T gives us camera-to-world rotation
    this.cameraAxes.setRotationFromMatrix(rotMatrix);

    // Compute image plane corners in world coordinates
    // Image plane is at z = f in camera space (we normalize to displayScale)
    const focalDisplay = this.displayScale;
    const planeW = (imageWidth / intrinsics.fx) * focalDisplay;
    const planeH = (imageHeight / intrinsics.fy) * focalDisplay;

    // Principal point offset
    const ppOffsetX = ((intrinsics.cx / imageWidth) - 0.5) * planeW;
    const ppOffsetY = -((intrinsics.cy / imageHeight) - 0.5) * planeH;

    // Image plane corners in camera space (camera looks along -Z, plane is in front)
    const corners = [
      { x: -planeW / 2 + ppOffsetX, y: planeH / 2 + ppOffsetY, z: -focalDisplay },  // top-left
      { x: planeW / 2 + ppOffsetX, y: planeH / 2 + ppOffsetY, z: -focalDisplay },   // top-right
      { x: planeW / 2 + ppOffsetX, y: -planeH / 2 + ppOffsetY, z: -focalDisplay },  // bottom-right
      { x: -planeW / 2 + ppOffsetX, y: -planeH / 2 + ppOffsetY, z: -focalDisplay }, // bottom-left
    ];

    // Transform corners to world space: worldPoint = R^T * camPoint + center
    const worldCorners = corners.map((c) => ({
      x: center.x + R[0] * c.x + R[3] * c.y + R[6] * c.z,
      y: center.y + R[1] * c.x + R[4] * c.y + R[7] * c.z,
      z: center.z + R[2] * c.x + R[5] * c.y + R[8] * c.z,
    }));

    // Update frustum line vertices
    // Vertex 0 = pinhole (camera center)
    // Vertices 1-4 = image plane corners
    const positions = this.frustumLines.geometry.attributes.position as THREE.BufferAttribute;
    const arr = positions.array as Float32Array;

    // Pinhole
    arr[0] = center.x; arr[1] = center.y; arr[2] = center.z;
    // Corners
    for (let i = 0; i < 4; i++) {
      arr[(i + 1) * 3 + 0] = worldCorners[i].x;
      arr[(i + 1) * 3 + 1] = worldCorners[i].y;
      arr[(i + 1) * 3 + 2] = worldCorners[i].z;
    }
    positions.needsUpdate = true;
    this.frustumLines.geometry.computeBoundingSphere();

    // Update image plane mesh position and orientation
    const planeCenter = {
      x: (worldCorners[0].x + worldCorners[2].x) / 2,
      y: (worldCorners[0].y + worldCorners[2].y) / 2,
      z: (worldCorners[0].z + worldCorners[2].z) / 2,
    };
    this.imagePlaneMesh.position.set(planeCenter.x, planeCenter.y, planeCenter.z);
    this.imagePlaneMesh.setRotationFromMatrix(rotMatrix);
    this.imagePlaneMesh.scale.set(planeW, planeH, 1);
  }
}
