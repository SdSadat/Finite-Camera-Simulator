import type { CameraIntrinsics, CameraExtrinsics, Mat3x4, Point3D, Point2D } from '../types';
import { buildK } from './intrinsics';
import { buildRt, getCameraCenter, eulerToRotationMatrix } from './extrinsics';

/**
 * Build the full 3x4 projection matrix P = K * [R|t].
 */
export function buildProjectionMatrix(
  intrinsics: CameraIntrinsics,
  extrinsics: CameraExtrinsics,
): Mat3x4 {
  const K = buildK(intrinsics);
  const Rt = buildRt(extrinsics);

  // P = K (3x3) * [R|t] (3x4) -> 3x4
  const P: number[] = new Array(12);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 4; j++) {
      let sum = 0;
      for (let k = 0; k < 3; k++) {
        sum += K[i * 3 + k] * Rt[k * 4 + j];
      }
      P[i * 4 + j] = sum;
    }
  }

  return P as unknown as Mat3x4;
}

/**
 * Transform a world point to camera coordinates: x_cam = R * x_world + t.
 */
function worldToCamera(
  extrinsics: CameraExtrinsics,
  worldPoint: Point3D,
): { xc: number; yc: number; zc: number } {
  const R = eulerToRotationMatrix(extrinsics.pitch, extrinsics.yaw, extrinsics.roll);
  const { x, y, z } = worldPoint;
  return {
    xc: R[0] * x + R[1] * y + R[2] * z + extrinsics.tx,
    yc: R[3] * x + R[4] * y + R[5] * z + extrinsics.ty,
    zc: R[6] * x + R[7] * y + R[8] * z + extrinsics.tz,
  };
}

/**
 * Project a 3D world point to screen pixel coordinates that match Three.js rendering.
 *
 * Three.js cameras look along -Z in camera space. Visible points have z_cam < 0.
 * We define depth = -z_cam (positive when visible).
 *
 * The mapping from camera coords to screen pixels is:
 *   u = fx * x_cam / depth + s * y_cam / depth + cx
 *   v = (imageHeight - cy) - fy * y_cam / depth
 *
 * Returns null if the point is behind the camera.
 */
export function projectToScreen(
  intrinsics: CameraIntrinsics,
  extrinsics: CameraExtrinsics,
  worldPoint: Point3D,
  imageWidth: number,
  imageHeight: number,
): { u: number; v: number; depth: number } | null {
  const { xc, yc, zc } = worldToCamera(extrinsics, worldPoint);
  const depth = -zc; // positive = in front of camera
  if (depth <= 0) return null;

  const { fx, fy, cx, cy, skew: s } = intrinsics;
  const u = fx * xc / depth + s * yc / depth + cx;
  const v = (imageHeight - cy) - fy * yc / depth;

  // Bounds check
  if (u < 0 || u > imageWidth || v < 0 || v > imageHeight) return null;

  return { u, v, depth };
}

/**
 * Compute the 3D ray from camera center through a screen pixel.
 * Screen pixels match the Three.js -Z look convention.
 *
 * Inverse of projectToScreen:
 *   yn = ((imageHeight - cy) - v) / fy
 *   xn = (u - cx - s * yn) / fx
 *   direction_camera = [xn, yn, -1]
 *   direction_world = R^T * direction_camera
 */
export function backprojectRay(
  intrinsics: CameraIntrinsics,
  extrinsics: CameraExtrinsics,
  imagePoint: Point2D,
  imageHeight: number,
): { origin: Point3D; direction: Point3D } {
  const origin = getCameraCenter(extrinsics);

  const { fx, fy, cx, cy, skew: s } = intrinsics;
  const yn = ((imageHeight - cy) - imagePoint.v) / fy;
  const xn = (imagePoint.u - cx - s * yn) / fx;

  // Direction in camera space: [xn, yn, -1] (camera looks along -Z)
  // Transform to world: R^T * [xn, yn, -1]
  // R^T columns = R rows, so (R^T * v).i = R[0+i]*vx + R[3+i]*vy + R[6+i]*vz
  const R = eulerToRotationMatrix(extrinsics.pitch, extrinsics.yaw, extrinsics.roll);
  const dx = R[0] * xn + R[3] * yn - R[6];
  const dy = R[1] * xn + R[4] * yn - R[7];
  const dz = R[2] * xn + R[5] * yn - R[8];

  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);

  return {
    origin,
    direction: { x: dx / len, y: dy / len, z: dz / len },
  };
}

/**
 * Compute where a 3D world point projects onto the image plane in 3D world coordinates.
 * Uses screen-matching pixel coordinates so hit points align with the rendered texture.
 */
export function worldPointToImagePlane3D(
  intrinsics: CameraIntrinsics,
  extrinsics: CameraExtrinsics,
  worldPoint: Point3D,
  imageWidth: number,
  imageHeight: number,
): Point3D | null {
  const screen = projectToScreen(intrinsics, extrinsics, worldPoint, imageWidth, imageHeight);
  if (!screen) return null;

  // Convert screen pixel coords to normalized image plane position
  // Map [0, imageWidth] -> [-0.5, 0.5] and [0, imageHeight] -> [0.5, -0.5] (flip Y for 3D)
  const planeWidth = imageWidth / intrinsics.fx;
  const planeHeight = imageHeight / intrinsics.fy;

  const nx = (screen.u / imageWidth - 0.5) * planeWidth;
  const ny = -(screen.v / imageHeight - 0.5) * planeHeight;
  const focalDisplay = 1.0;

  // Transform from camera space to world: R^T * [nx, ny, -focalDisplay] + center
  const center = getCameraCenter(extrinsics);
  const R = eulerToRotationMatrix(extrinsics.pitch, extrinsics.yaw, extrinsics.roll);

  return {
    x: center.x + R[0] * nx + R[3] * ny - R[6] * focalDisplay,
    y: center.y + R[1] * nx + R[4] * ny - R[7] * focalDisplay,
    z: center.z + R[2] * nx + R[5] * ny - R[8] * focalDisplay,
  };
}
