import type { CameraIntrinsics, Mat3 } from '../types';

/**
 * Build the 3x3 intrinsic matrix K from parameters.
 *
 *     | fx   s   cx |
 * K = |  0  fy   cy |
 *     |  0   0    1 |
 */
export function buildK(p: CameraIntrinsics): Mat3 {
  return [
    p.fx, p.skew, p.cx,
       0,  p.fy,  p.cy,
       0,     0,     1,
  ];
}

/**
 * Compute the inverse of the intrinsic matrix K.
 *
 * K^{-1} = (1/fx) * | 1   -s/fy   (s*cy - fy*cx)/(fy) |
 *                    | 0   fx/fy   -cx * ... |
 *                    | 0    0       fx*fy |
 *
 * Direct formula for upper-triangular 3x3:
 */
export function invertK(p: CameraIntrinsics): Mat3 {
  const { fx, fy, cx, cy, skew: s } = p;
  const det = fx * fy; // det(K) = fx * fy * 1
  const invDet = 1 / det;

  return [
    fy * invDet,  -s * invDet,  (s * cy - fy * cx) * invDet,
              0,  fx * invDet,  -fx * cy * invDet,
              0,            0,   1,
  ];
}
