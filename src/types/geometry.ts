/** A point in 3D Euclidean space */
export interface Point3D {
  x: number;
  y: number;
  z: number;
}

/** A point in 2D image space */
export interface Point2D {
  u: number;
  v: number;
}

/** Homogeneous coordinates (3D -> 4-vector) */
export type HomogeneousPoint3D = [number, number, number, number];

/** Homogeneous coordinates (2D -> 3-vector) */
export type HomogeneousPoint2D = [number, number, number];

/** A 3D line defined by two points */
export interface Line3D {
  start: Point3D;
  end: Point3D;
}

/** A 3D plane: ax + by + cz + d = 0 */
export interface Plane3D {
  normal: Point3D; // (a, b, c)
  d: number;
}

/** Scene object descriptor */
export interface SceneObject {
  id: string;
  type: 'point' | 'line' | 'plane' | 'cube' | 'grid' | 'custom';
  label: string;
  color: string;
  position: Point3D;
  visible: boolean;
}
