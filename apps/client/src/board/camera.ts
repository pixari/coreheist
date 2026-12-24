/**
 * The camera's own moves, on top of where the person put it: the entrance, the shake of a blow, the
 * push on a big moment. They are added just before a frame is drawn and taken away after it, so
 * picking, zooming and turning always work from the person's camera.
 */
import * as THREE from 'three/webgpu';

const ENTER_MS = 1900;

export class CameraMoves {
  /** The device asks for reduced motion: the camera never moves by itself. */
  still = false;
  #trauma = 0;
  #push = 0;
  #pushGoal = 0;
  #pushUntil = 0;
  #enterFrom = -1;
  #clock = 0;
  readonly #position = new THREE.Vector3();
  readonly #quaternion = new THREE.Quaternion();

  /** A blow: `power` from 0 to 1. */
  shake(power: number): void {
    if (!this.still) this.#trauma = Math.min(1, this.#trauma + power);
  }

  /** Moves in a little (0.1 is ten percent) and back out after `ms`. */
  push(amount: number, ms: number): void {
    if (this.still) return;
    this.#pushGoal = amount;
    this.#pushUntil = this.#clock + ms;
  }

  /** The sweep down to the board at the start of a match. */
  enter(): void {
    if (!this.still) this.#enterFrom = this.#clock;
  }

  /** Any touch ends the entrance. */
  skip(): void {
    this.#enterFrom = -1;
  }

  clear(): void {
    this.#trauma = this.#push = this.#pushGoal = 0;
    this.#enterFrom = -1;
  }

  /** Whether the camera is moving by itself. */
  get active(): boolean {
    return this.#trauma > 0.001 || this.#push > 0.001 || this.#pushGoal > 0 || this.#enterFrom >= 0;
  }

  /** Draws a frame with the moves added to `camera`, which looks at `target`. */
  around(now: number, dt: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3, draw: () => void): void {
    this.#clock = now;
    const s = Math.min(0.1, dt / 1000);
    this.#trauma = Math.max(0, this.#trauma - s * 2.2);
    if (now > this.#pushUntil) this.#pushGoal = 0;
    this.#push += (this.#pushGoal - this.#push) * (1 - Math.exp(-s * (this.#pushGoal > 0 ? 14 : 5)));
    if (this.#push < 0.001 && this.#pushGoal === 0) this.#push = 0;
    if (!this.active) { draw(); return; }
    this.#position.copy(camera.position);
    this.#quaternion.copy(camera.quaternion);
    const zoom = camera.zoom;
    const far = camera.position.distanceTo(target);
    if (this.#enterFrom >= 0) {
      const k = (now - this.#enterFrom) / ENTER_MS;
      if (k >= 1) this.#enterFrom = -1;
      else {
        const left = (1 - Math.max(0, k)) ** 3;
        const sp = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
        sp.theta += left * 0.75;
        sp.phi = Math.min(1.35, sp.phi + left * 0.5);
        sp.radius *= 1 - left * 0.42;
        camera.position.setFromSpherical(sp).add(target);
        camera.lookAt(target);
      }
    }
    if (this.#trauma > 0) {
      const a = this.#trauma ** 2 * far * 0.013;
      const t = now / 1000;
      camera.translateX(a * Math.sin(t * 71));
      camera.translateY(a * Math.sin(t * 83 + 1.3));
      camera.rotateZ(this.#trauma ** 2 * 0.012 * Math.sin(t * 59 + 2));
    }
    camera.zoom = zoom * (1 + this.#push);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    draw();
    camera.position.copy(this.#position);
    camera.quaternion.copy(this.#quaternion);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
