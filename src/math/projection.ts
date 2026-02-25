import type { CameraIntrinsics, CameraExtrinsics, Mat3x4, Point3D, Point2D } from '../types';
import { buildK } from './intrinsics';
import { buildRt, getCameraCenter } from './extrinsics';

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
  // P[i][j] = sum_k K[i][k] * Rt[k][j]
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
 * Project a 3D world point to a 2D image point using P.
 * Returns pixel coords and depth (z in camera frame).
 */
export function projectPoint(
  P: Mat3x4,
  worldPoint: Point3D,
): { point: Point2D; depth: number } {
  const { x, y, z } = worldPoint;

  // Homogeneous: [u', v', w'] = P * [x, y, z, 1]^T
  const u_ = P[0] * x + P[1] * y + P[2] * z + P[3];
  const v_ = P[4] * x + P[5] * y + P[6] * z + P[7];
  const w_ = P[8] * x + P[9] * y + P[10] * z + P[11];

  // Dehomogenize
  const u = u_ / w_;
  const v = v_ / w_;

  return {
    point: { u, v },
    depth: w_, // positive = in front of camera
  };
}

/**
 * Compute the 3D ray from camera center through an image point.
 * Used to visualize projection rays in the 3D scene.
 */
export function backprojectRay(
  intrinsics: CameraIntrinsics,
  extrinsics: CameraExtrinsics,
  imagePoint: Point2D,
): { origin: Point3D; direction: Point3D } {
  const origin = getCameraCenter(extrinsics);

  // Convert pixel to normalized camera coords: K^{-1} * [u, v, 1]^T
  const { fx, fy, cx, cy, skew: s } = intrinsics;
  const xn = (imagePoint.u - cx - s * (imagePoint.v - cy) / fy) / fx;
  const yn = (imagePoint.v - cy) / fy;
  const zn = 1;

  // Transform direction from camera frame to world frame
  // direction_world = R^T * direction_cam
  const Rt = buildRt(extrinsics);
  // R^T columns are rows of R in Rt
  const dx = Rt[0] * xn + Rt[1] * yn + Rt[2] * zn;
  const dy = Rt[4] * xn + Rt[5] * yn + Rt[6] * zn;
  const dz = Rt[8] * xn + Rt[9] * yn + Rt[10] * zn;

  // Normalize direction
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);

  return {
    origin,
    direction: { x: dx / len, y: dy / len, z: dz / len },
  };
}

/**
 * Compute where a 3D world point projects onto the image plane in 3D world coordinates.
 * The image plane is a physical plane located at distance f from the camera center.
 */
export function worldPointToImagePlane3D(
  intrinsics: CameraIntrinsics,
  extrinsics: CameraExtrinsics,
  worldPoint: Point3D,
  imageWidth: number,
  imageHeight: number,
): Point3D | null {
  const P = buildProjectionMatrix(intrinsics, extrinsics);
  const { point, depth } = projectPoint(P, worldPoint);

  // Point is behind camera
  if (depth <= 0) return null;

  // Convert pixel coords to normalized image plane coords
  // Map [0, imageWidth] -> [-0.5, 0.5] and [0, imageHeight] -> [-0.5, 0.5]
  const nx = (point.u / imageWidth - 0.5);
  const ny = -(point.v / imageHeight - 0.5); // flip Y for 3D

  // The image plane in camera space is at z = f (we use a normalized f = 1)
  // Scale the plane based on focal length to get physical size
  const planeWidth = imageWidth / intrinsics.fx;
  const planeHeight = imageHeight / intrinsics.fy;

  // Point on image plane in camera coords
  const camX = nx * planeWidth;
  const camY = ny * planeHeight;
  const camZ = 1; // focal distance normalized

  // Transform to world coords
  const center = getCameraCenter(extrinsics);
  const Rt = buildRt(extrinsics);

  // R^T * camPoint + center
  return {
    x: center.x + Rt[0] * camX + Rt[1] * camY + Rt[2] * camZ,
    y: center.y + Rt[4] * camX + Rt[5] * camY + Rt[6] * camZ,
    z: center.z + Rt[8] * camX + Rt[9] * camY + Rt[10] * camZ,
  };
}
