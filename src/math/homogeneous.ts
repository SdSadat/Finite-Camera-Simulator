import type { Point3D, Point2D, HomogeneousPoint3D, HomogeneousPoint2D } from '../types';

/** Convert 3D point to homogeneous coordinates */
export function toHomogeneous3D(p: Point3D): HomogeneousPoint3D {
  return [p.x, p.y, p.z, 1];
}

/** Convert homogeneous 3D point back to Euclidean */
export function fromHomogeneous3D(h: HomogeneousPoint3D): Point3D {
  return { x: h[0] / h[3], y: h[1] / h[3], z: h[2] / h[3] };
}

/** Convert 2D point to homogeneous coordinates */
export function toHomogeneous2D(p: Point2D): HomogeneousPoint2D {
  return [p.u, p.v, 1];
}

/** Convert homogeneous 2D point back to Euclidean */
export function fromHomogeneous2D(h: HomogeneousPoint2D): Point2D {
  return { u: h[0] / h[2], v: h[1] / h[2] };
}

/** Cross product of two 3-vectors (used for line-from-points in homogeneous coords) */
export function cross3(a: HomogeneousPoint2D, b: HomogeneousPoint2D): HomogeneousPoint2D {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/** Dot product of two 3-vectors */
export function dot3(a: HomogeneousPoint2D, b: HomogeneousPoint2D): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** Multiply 3x3 matrix by 3-vector */
export function mat3MulVec3(
  m: [number, number, number, number, number, number, number, number, number],
  v: [number, number, number],
): [number, number, number] {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}
