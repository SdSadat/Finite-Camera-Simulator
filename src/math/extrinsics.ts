import type { CameraExtrinsics, Mat3, Mat3x4 } from '../types';

const DEG2RAD = Math.PI / 180;

/**
 * Build 3x3 rotation matrix from Euler angles (degrees).
 * Convention: R = Rz(roll) * Ry(yaw) * Rx(pitch)
 * This produces a rotation that first pitches about X, then yaws about Y, then rolls about Z.
 */
export function eulerToRotationMatrix(pitch: number, yaw: number, roll: number): Mat3 {
  const p = pitch * DEG2RAD;
  const y = yaw * DEG2RAD;
  const r = roll * DEG2RAD;

  const cp = Math.cos(p), sp = Math.sin(p);
  const cy = Math.cos(y), sy = Math.sin(y);
  const cr = Math.cos(r), sr = Math.sin(r);

  // R = Rz * Ry * Rx
  return [
    cr * cy,                  cr * sy * sp - sr * cp,   cr * sy * cp + sr * sp,
    sr * cy,                  sr * sy * sp + cr * cp,   sr * sy * cp - cr * sp,
    -sy,                      cy * sp,                  cy * cp,
  ];
}

/**
 * Build the 3x4 extrinsic matrix [R|t].
 * This maps world coordinates to camera coordinates.
 */
export function buildRt(params: CameraExtrinsics): Mat3x4 {
  const R = eulerToRotationMatrix(params.pitch, params.yaw, params.roll);
  return [
    R[0], R[1], R[2], params.tx,
    R[3], R[4], R[5], params.ty,
    R[6], R[7], R[8], params.tz,
  ];
}

/**
 * Get the camera center in world coordinates.
 * C = -R^T * t
 */
export function getCameraCenter(params: CameraExtrinsics): { x: number; y: number; z: number } {
  const R = eulerToRotationMatrix(params.pitch, params.yaw, params.roll);
  const { tx, ty, tz } = params;

  // R^T * t (R is orthogonal, so R^{-1} = R^T)
  return {
    x: -(R[0] * tx + R[3] * ty + R[6] * tz),
    y: -(R[1] * tx + R[4] * ty + R[7] * tz),
    z: -(R[2] * tx + R[5] * ty + R[8] * tz),
  };
}

/**
 * Build the rotation matrix columns as camera axes in world space.
 * Returns the right, up, and forward (-Z) vectors of the camera frame.
 */
export function getCameraAxes(params: CameraExtrinsics): {
  right: { x: number; y: number; z: number };
  up: { x: number; y: number; z: number };
  forward: { x: number; y: number; z: number };
} {
  const R = eulerToRotationMatrix(params.pitch, params.yaw, params.roll);
  // Camera axes in world = columns of R^T = rows of R
  return {
    right:   { x: R[0], y: R[3], z: R[6] },
    up:      { x: R[1], y: R[4], z: R[7] },
    forward: { x: -R[2], y: -R[5], z: -R[8] }, // camera looks down -Z
  };
}
