import * as THREE from 'three';
import type { ISceneManager } from '../types';

/**
 * Manages the Three.js scene: lighting, ground plane, grid, coordinate axes,
 * and provides an interface for modules to add/remove objects.
 */
export class SceneManager implements ISceneManager {
  private scene: THREE.Scene;
  private objects: Map<string, THREE.Object3D> = new Map();
  private helpers: Map<string, THREE.Object3D> = new Map();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.setupLighting();
    this.setupGround();
    this.setupDefaultObjects();
  }

  private setupLighting(): void {
    // Ambient light for overall illumination
    const ambient = new THREE.AmbientLight(0x404060, 0.6);
    this.scene.add(ambient);

    // Directional light for shadows and depth
    const directional = new THREE.DirectionalLight(0xffffff, 0.8);
    directional.position.set(10, 15, 10);
    this.scene.add(directional);

    // Hemisphere light for natural sky/ground coloring
    const hemisphere = new THREE.HemisphereLight(0x8888ff, 0x444422, 0.4);
    this.scene.add(hemisphere);
  }

  private setupGround(): void {
    // Ground grid
    const gridHelper = new THREE.GridHelper(20, 20, 0x444466, 0x333355);
    gridHelper.position.y = 0;
    this.scene.add(gridHelper);
    this.helpers.set('ground-grid', gridHelper);

    // Origin axes
    const axesHelper = new THREE.AxesHelper(3);
    this.scene.add(axesHelper);
    this.helpers.set('world-axes', axesHelper);
  }

  private setupDefaultObjects(): void {
    // A colorful cube
    const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
    const cubeMat = new THREE.MeshPhongMaterial({ color: 0x4fc3f7 });
    const cube = new THREE.Mesh(cubeGeo, cubeMat);
    cube.position.set(0, 0.5, 0);
    this.addObject('default-cube', cube);

    // A red sphere
    const sphereGeo = new THREE.SphereGeometry(0.4, 32, 32);
    const sphereMat = new THREE.MeshPhongMaterial({ color: 0xef5350 });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.position.set(2, 0.4, 1);
    this.addObject('default-sphere', sphere);

    // A green cylinder
    const cylGeo = new THREE.CylinderGeometry(0.3, 0.3, 1.5, 32);
    const cylMat = new THREE.MeshPhongMaterial({ color: 0x81c784 });
    const cyl = new THREE.Mesh(cylGeo, cylMat);
    cyl.position.set(-1.5, 0.75, -1);
    this.addObject('default-cylinder', cyl);

    // A small yellow tetrahedron
    const tetraGeo = new THREE.TetrahedronGeometry(0.5);
    const tetraMat = new THREE.MeshPhongMaterial({ color: 0xffb74d });
    const tetra = new THREE.Mesh(tetraGeo, tetraMat);
    tetra.position.set(1, 0.5, -2);
    this.addObject('default-tetra', tetra);

    // Wireframe floor plane for depth reference
    const planeGeo = new THREE.PlaneGeometry(6, 6);
    const planeMat = new THREE.MeshPhongMaterial({
      color: 0x2a2a4a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.3,
    });
    const plane = new THREE.Mesh(planeGeo, planeMat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = 0.01;
    this.addObject('ground-plane', plane);
  }

  getScene(): THREE.Scene {
    return this.scene;
  }

  addObject(id: string, obj: THREE.Object3D): void {
    // Remove existing if any
    if (this.objects.has(id)) {
      this.scene.remove(this.objects.get(id)!);
    }
    obj.name = id;
    this.objects.set(id, obj);
    this.scene.add(obj);
  }

  removeObject(id: string): void {
    const obj = this.objects.get(id);
    if (obj) {
      this.scene.remove(obj);
      this.objects.delete(id);
    }
  }

  getObject(id: string): THREE.Object3D | undefined {
    return this.objects.get(id);
  }

  setHelperVisibility(helperId: string, visible: boolean): void {
    const helper = this.helpers.get(helperId);
    if (helper) {
      helper.visible = visible;
    }
  }
}
