import { TILE, type TilePoint } from "./village";
import { agentWorkstations, buildingFor, regionFor, worldCamera, worldHeight, worldWidth, type WorldCamera } from "./world";
import type { ActorPose } from "./interactions";
import type { CameraTarget } from "./cinematicDirector";
import type { AgentId } from "./sceneState";
export interface CameraCommand {
  revision: number;
  action: "cinematic" | "focus" | "zoom-in" | "zoom-out";
  target: CameraTarget;
  storyId?: string;
}
const topInset = (width: number, height: number) => Math.min(width < 650 ? 84 : 48, height*0.25);

export function targetCamera(target: CameraTarget, storyId: string | undefined, actors: ActorPose[], width: number, height: number) {
  let bounds;
  if (target === "resident" || target === "cipher" || target in agentWorkstations) {
    const id = target === "resident" ? storyId : target === "cipher" ? "CIPHER" : target;
    const actor = actors.find(actor => actor.id === id) ?? agentWorkstations[id as AgentId];
    if (actor) bounds = { x: actor.x/TILE-5, y: actor.y/TILE-4, w: 10, h: 8 };
  }
  if (target === "home" || target === "office" || target === "workplace") bounds = buildingFor(target, storyId);
  if (target === "neighborhood") bounds = regionFor(storyId);
  const inset = topInset(width, height);
  const camera = worldCamera(width, Math.max(1,height-inset), bounds);
  return { ...camera, top: camera.top+inset };
}

export function clampCamera(camera: WorldCamera, width: number, height: number): WorldCamera {
  const fit = Math.min(width/worldWidth, Math.max(1,height-topInset(width,height))/worldHeight);
  const scale = Math.max(fit, Math.min(7, camera.scale));
  return {
    scale,
    left: worldWidth*scale <= width ? Math.max(0, Math.min(width-worldWidth*scale, camera.left)) : Math.max(width-worldWidth*scale, Math.min(0, camera.left)),
    top: worldHeight*scale <= height ? Math.max(0, Math.min(height-worldHeight*scale, camera.top)) : Math.max(height-worldHeight*scale, Math.min(0, camera.top)),
  };
}

export class CameraController {
  camera: WorldCamera;
  mode: "cinematic" | "focus" | "free" = "cinematic";
  private width: number;
  private height: number;

  constructor(width: number, height: number) {
    this.width = width; this.height = height;
    this.camera = worldCamera(width, height);
  }
  resize(width: number, height: number) {
    const centerX = (this.width/2-this.camera.left)/this.camera.scale;
    const centerY = (this.height/2-this.camera.top)/this.camera.scale;
    this.width = width; this.height = height;
    this.camera = clampCamera({ scale: this.camera.scale, left: width/2-centerX*this.camera.scale, top: height/2-centerY*this.camera.scale }, width, height);
  }
  pan(dx: number, dy: number) {
    this.mode = "free";
    this.camera = clampCamera({ ...this.camera, left: this.camera.left+dx, top: this.camera.top+dy }, this.width, this.height);
  }
  zoom(factor: number, anchor: TilePoint) {
    this.mode = "free";
    const x = (anchor.x-this.camera.left)/this.camera.scale;
    const y = (anchor.y-this.camera.top)/this.camera.scale;
    const scale = Math.max(Math.min(this.width/worldWidth, Math.max(1,this.height-topInset(this.width,this.height))/worldHeight), Math.min(7, this.camera.scale*factor));
    this.camera = clampCamera({ scale, left: anchor.x-x*scale, top: anchor.y-y*scale }, this.width, this.height);
  }
  moveTo(target: WorldCamera, dt: number, cut: boolean) {
    if (this.mode === "free") return;
    const amount = cut ? 1 : 1-Math.exp(-Math.max(0, Math.min(dt,0.1))*4);
    this.camera = clampCamera({
      scale: this.camera.scale+(target.scale-this.camera.scale)*amount,
      left: this.camera.left+(target.left-this.camera.left)*amount,
      top: this.camera.top+(target.top-this.camera.top)*amount,
    }, this.width, this.height);
  }
}
