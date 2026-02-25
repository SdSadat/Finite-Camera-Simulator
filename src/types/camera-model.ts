/** The 3x3 intrinsic matrix parameters */
export interface CameraIntrinsics {
  fx: number; // focal length x (pixels)
  fy: number; // focal length y (pixels)
  cx: number; // principal point x
  cy: number; // principal point y
  skew: number; // skew coefficient (s)
}

/** Extrinsic parameters: camera pose in world */
export interface CameraExtrinsics {
  pitch: number; // rotation about X (degrees)
  yaw: number; // rotation about Y (degrees)
  roll: number; // rotation about Z (degrees)
  tx: number; // translation X
  ty: number; // translation Y
  tz: number; // translation Z
}

/** Lens distortion coefficients */
export interface DistortionParams {
  k1: number; // radial 1
  k2: number; // radial 2
  k3: number; // radial 3
  p1: number; // tangential 1
  p2: number; // tangential 2
}

/** The full camera model */
export interface CameraModel {
  intrinsics: CameraIntrinsics;
  extrinsics: CameraExtrinsics;
  distortion: DistortionParams;
  imageWidth: number;
  imageHeight: number;
}

/** A 3x3 matrix stored row-major as 9 floats */
export type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number,
];

/** A 3x4 matrix stored row-major as 12 floats */
export type Mat3x4 = [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];

/** A 4x4 matrix stored row-major as 16 floats */
export type Mat4 = [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];
