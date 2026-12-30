import * as T from 'three';
import { TrackballControls } from 'three/examples/jsm/controls/TrackballControls.js';
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';
import { toGeometry } from '../core/mesh';
import type { TriMesh } from '../core/mesh';

T.Mesh.prototype.raycast = acceleratedRaycast;
export const SCAN = new T.Color('#d8c39c'), CROWN = new T.Color('#f7f5ee');

export type Pointer = { x: number; y: number; event: PointerEvent };
export interface Handlers {
  /** Return true to take over the drag; otherwise the view turns. */
  down(p: Pointer): boolean;
  move(p: Pointer): void;
  up(p: Pointer): void;
  click(p: Pointer): void;
  hover(p: Pointer): void;
}

export class Viewer {
  readonly scene = new T.Scene();
  readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, -500, 1000);
  readonly controls: TrackballControls;
  readonly cutPlane = new T.Plane(new T.Vector3(1, 0, 0), 0);
  private readonly renderer: T.WebGLRenderer;
  private readonly ray = new T.Raycaster();
  private halfHeight = 40;

  constructor(private readonly canvas: HTMLCanvasElement, h: Handlers) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.ray.firstHitOnly = true;
    this.camera.position.set(0, -20, 200);
    const key = new T.DirectionalLight('#fff', 2.1), fill = new T.DirectionalLight('#bcd8dc', 0.7);
    key.position.set(-0.6, 0.9, 1);
    fill.position.set(1, -0.5, 0.4);
    this.camera.add(key, fill);
    this.scene.add(this.camera, new T.HemisphereLight('#fff', '#5d6b6b', 1));
    this.controls = new TrackballControls(this.camera, canvas);
    this.controls.staticMoving = true;
    this.controls.rotateSpeed = 2.4;
    this.controls.zoomSpeed = 1.1;

    let active = false, start: [number, number] | null = null, moved = false;
    const at = (event: PointerEvent): Pointer => {
      const r = canvas.getBoundingClientRect();
      return { x: ((event.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((event.clientY - r.top) / r.height) * 2, event };
    };
    // Capture phase on the parent: decide before the trackball sees the event.
    canvas.parentElement!.addEventListener('pointerdown', (e) => {
      if (e.target !== canvas) return;
      start = [e.clientX, e.clientY]; moved = false;
      if (e.button === 0 && h.down(at(e))) {
        active = true;
        canvas.setPointerCapture(e.pointerId);
        e.stopPropagation();
      }
    }, true);
    canvas.addEventListener('pointermove', (e) => {
      if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4) moved = true;
      if (active) h.move(at(e)); else if (!start) h.hover(at(e));
    });
    const end = (e: PointerEvent) => {
      if (active) h.up(at(e)); else if (start && !moved && e.type === 'pointerup') h.click(at(e));
      active = false; start = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    new ResizeObserver(() => this.resize()).observe(canvas.parentElement!);
    this.resize();
    this.renderer.setAnimationLoop(() => { this.controls.update(); this.renderer.render(this.scene, this.camera); });
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const a = w / h, half = this.halfHeight * Math.max(1, 1 / a);
    Object.assign(this.camera, { left: -half * a, right: half * a, top: half, bottom: -half });
    this.camera.updateProjectionMatrix();
    this.controls.handleResize();
  }

  makeMesh(m: TriMesh, colour: T.Color): T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> {
    const g = toGeometry({ positions: m.positions, indices: m.indices.slice() });
    const c = new Float32Array(m.positions.length);
    for (let i = 0; i < c.length; i += 3) colour.toArray(c, i);
    g.setAttribute('color', new T.BufferAttribute(c, 3));
    g.boundsTree = new MeshBVH(g);
    return new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: T.DoubleSide }));
  }

  pick(p: Pointer, objects: T.Object3D[]): T.Intersection | null {
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(new T.Vector2(p.x, p.y), this.camera);
    return this.ray.intersectObjects(objects.filter((o) => o.visible), false)[0] ?? null;
  }

  /** Millimetres on screen per pixel, for picking handles at a constant distance. */
  get mmPerPixel() { return (this.camera.top - this.camera.bottom) / this.camera.zoom / this.canvas.clientHeight; }
  /** Direction from the object to the viewer. */
  get towardsViewer() { return this.camera.position.clone().sub(this.controls.target).normalize(); }

  look(target: T.Vector3, from: T.Vector3, up: T.Vector3, width: number) {
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(from.clone().normalize(), 200);
    this.camera.up.copy(up).normalize();
    this.camera.zoom = Math.min(this.camera.right - this.camera.left, this.camera.top - this.camera.bottom) / width;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  setClipping(on: boolean) { this.renderer.localClippingEnabled = on; }
}
