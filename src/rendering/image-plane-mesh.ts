import * as THREE from 'three';
import type { CameraIntrinsics, CameraExtrinsics } from '../types';
import { getCameraCenter, eulerToRotationMatrix } from '../math/extrinsics';

/**
 * The image plane rendered as a floating textured quad in the 3D scene.
 *
 * Renders the scene from the virtual camera into an off-screen RenderTarget,
 * then applies that texture to a quad positioned at the correct location
 * in 3D space (at focal distance from the camera center).
 *
 * This creates the educational "aha" moment: students see the projected image
 * as a physical object in 3D space with rays converging through the pinhole.
 */
export class ImagePlaneMesh {
  private mesh: THREE.Mesh;
  private renderTarget: THREE.WebGLRenderTarget;
  private material: THREE.MeshBasicMaterial;
  private borderLines: THREE.LineSegments;

  // Resolution of the off-screen render
  private readonly rtWidth = 1024;
  private readonly rtHeight = 768;

  // Display scale factor (how big the image plane appears in 3D)
  private readonly displayScale = 1.0;

  constructor(scene: THREE.Scene) {
    // Off-screen render target
    this.renderTarget = new THREE.WebGLRenderTarget(this.rtWidth, this.rtHeight, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
    });

    // Material with the render target texture
    this.material = new THREE.MeshBasicMaterial({
      map: this.renderTarget.texture,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    // The quad mesh
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material);
    this.mesh.name = 'image-plane-textured';
    this.mesh.renderOrder = 1; // Render after other objects for proper transparency

    // Set to helper layer so it only shows in orbit view
    this.mesh.layers.set(1);
    scene.add(this.mesh);

    // Glowing border around the image plane
    const borderGeo = new THREE.BufferGeometry();
    const borderPositions = new Float32Array(5 * 3); // 4 corners + close loop = 5 vertices
    borderGeo.setAttribute('position', new THREE.BufferAttribute(borderPositions, 3));
    borderGeo.setIndex([0, 1, 1, 2, 2, 3, 3, 0]);
    const borderMat = new THREE.LineBasicMaterial({
      color: 0x4488ff,
      linewidth: 2,
      transparent: true,
      opacity: 0.8,
    });
    this.borderLines = new THREE.LineSegments(borderGeo, borderMat);
    this.borderLines.name = 'image-plane-border';
    this.borderLines.layers.set(1);
    scene.add(this.borderLines);
  }

  /**
   * Render the scene from the virtual camera to the off-screen target.
   * Must be called before the main render pass.
   */
  updateTexture(renderer: THREE.WebGLRenderer, scene: THREE.Scene, virtualCamera: THREE.Camera): void {
    // Temporarily enable only layer 0 (scene objects, not helpers)
    // so the image plane texture doesn't show the camera rig or rays
    const currentRenderTarget = renderer.getRenderTarget();

    renderer.setRenderTarget(this.renderTarget);
    renderer.clear();
    renderer.render(scene, virtualCamera);
    renderer.setRenderTarget(currentRenderTarget);
  }

  /**
   * Update the quad position/orientation based on camera parameters.
   */
  updateGeometry(
    intrinsics: CameraIntrinsics,
    extrinsics: CameraExtrinsics,
    imageWidth: number,
    imageHeight: number,
  ): void {
    const center = getCameraCenter(extrinsics);
    const R = eulerToRotationMatrix(extrinsics.pitch, extrinsics.yaw, extrinsics.roll);
    const focalDisplay = this.displayScale;

    // Image plane physical size in world units
    const planeW = (imageWidth / intrinsics.fx) * focalDisplay;
    const planeH = (imageHeight / intrinsics.fy) * focalDisplay;

    // Principal point offset
    const ppOffsetX = ((intrinsics.cx / imageWidth) - 0.5) * planeW;
    const ppOffsetY = -((intrinsics.cy / imageHeight) - 0.5) * planeH;

    // Image plane center in camera space (in front of camera, along -Z)
    const camCenter = { x: ppOffsetX, y: ppOffsetY, z: -focalDisplay };

    // Transform to world space using R^T (camera-to-world rotation)
    const worldCenter = {
      x: center.x + R[0] * camCenter.x + R[3] * camCenter.y + R[6] * camCenter.z,
      y: center.y + R[1] * camCenter.x + R[4] * camCenter.y + R[7] * camCenter.z,
      z: center.z + R[2] * camCenter.x + R[5] * camCenter.y + R[8] * camCenter.z,
    };

    // R^T rotation matrix for orientation
    const rotMatrix = new THREE.Matrix4().set(
      R[0], R[3], R[6], 0,
      R[1], R[4], R[7], 0,
      R[2], R[5], R[8], 0,
      0, 0, 0, 1,
    );

    this.mesh.position.set(worldCenter.x, worldCenter.y, worldCenter.z);
    this.mesh.setRotationFromMatrix(rotMatrix);
    this.mesh.scale.set(planeW, planeH, 1);

    // Update border corners (in front of camera, along -Z)
    const corners = [
      { x: -planeW / 2 + ppOffsetX, y: planeH / 2 + ppOffsetY, z: -focalDisplay },
      { x: planeW / 2 + ppOffsetX, y: planeH / 2 + ppOffsetY, z: -focalDisplay },
      { x: planeW / 2 + ppOffsetX, y: -planeH / 2 + ppOffsetY, z: -focalDisplay },
      { x: -planeW / 2 + ppOffsetX, y: -planeH / 2 + ppOffsetY, z: -focalDisplay },
    ];

    const worldCorners = corners.map((c) => ({
      x: center.x + R[0] * c.x + R[3] * c.y + R[6] * c.z,
      y: center.y + R[1] * c.x + R[4] * c.y + R[7] * c.z,
      z: center.z + R[2] * c.x + R[5] * c.y + R[8] * c.z,
    }));

    const borderPos = this.borderLines.geometry.attributes.position as THREE.BufferAttribute;
    const arr = borderPos.array as Float32Array;
    for (let i = 0; i < 4; i++) {
      arr[i * 3 + 0] = worldCorners[i].x;
      arr[i * 3 + 1] = worldCorners[i].y;
      arr[i * 3 + 2] = worldCorners[i].z;
    }
    borderPos.needsUpdate = true;
    this.borderLines.geometry.computeBoundingSphere();
  }

  setVisible(visible: boolean): void {
    this.mesh.visible = visible;
    this.borderLines.visible = visible;
  }

  dispose(): void {
    this.renderTarget.dispose();
    this.material.dispose();
    this.mesh.geometry.dispose();
    this.borderLines.geometry.dispose();
    (this.borderLines.material as THREE.Material).dispose();
  }
}
