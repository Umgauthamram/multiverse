export type Facing = "north" | "east" | "south" | "west";
export type CharacterActivity = "idle" | "walk" | "sit" | "work" | "rest" | "sleep" | "talk" | "eat";
export interface Appearance {
  skin: string;
  hair: string;
  shirt: string;
  trousers: string;
  style: "short" | "long" | "cap";
  glasses: boolean;
}

export const characterClips: Record<CharacterActivity, { frames: number; fps: number }> = {
  idle: { frames: 4, fps: 1 },
  walk: { frames: 4, fps: 7 },
  sit: { frames: 4, fps: 1 },
  work: { frames: 4, fps: 4 },
  rest: { frames: 4, fps: 0.7 },
  sleep: { frames: 4, fps: 0.5 },
  talk: { frames: 4, fps: 3 },
  eat: { frames: 4, fps: 2 },
};
const activities = Object.keys(characterClips) as CharacterActivity[];
const directions: Facing[] = ["north", "east", "south", "west"];
export const SPRITE_SIZE = 24;

export function animationSample(activity: CharacterActivity, facing: Facing, seconds: number, reducedMotion = false) {
  const clip = characterClips[activity];
  const frame = reducedMotion ? 0 : Math.floor(Math.max(0, seconds)*clip.fps) % clip.frames;
  return {
    frame,
    x: (directions.indexOf(facing)*4 + frame)*SPRITE_SIZE,
    y: activities.indexOf(activity)*SPRITE_SIZE,
  };
}

export function facingFor(dx: number, dy: number): Facing {
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? "west" : "east";
  return dy < 0 ? "north" : "south";
}

// Visual identity is keyed by actor ID, never by mutable event metrics.
export function appearanceFor(id: string): Appearance {
  const index = ["S1", "S2", "S3", "S4", "RONIN", "SAGE", "CIPHER", "MUSE", "ATLAS", "FORGE", "ECHO", "SPARK", "NEXUS"].indexOf(id);
  const i = Math.max(0, index);
  return {
    skin: ["#dca77c", "#a97151", "#f0c9a2", "#c18a64"][i%4],
    hair: ["#453c36", "#352f34", "#805843", "#c69a62", "#625349"][i%5],
    shirt: ["#a65e52", "#5e8eae", "#8a658f", "#748956", "#537e80", "#b49569", "#517a99", "#bf7c68", "#879a77", "#ba9958", "#a07e9c", "#739f9b", "#7384a4"][i],
    trousers: ["#394b54", "#514b51", "#535547"][i%3],
    style: i%4 === 1 ? "long" : i%4 === 3 ? "cap" : "short",
    glasses: i%3 === 2,
  };
}

function paintFrame(ctx: CanvasRenderingContext2D, appearance: Appearance, activity: CharacterActivity, facing: Facing, frame: number) {
  const pixel = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const seated = ["sit", "work", "rest", "eat"].includes(activity);
  const stride = activity === "walk" ? [0, 1, 0, -1][frame] : 0;
  const lift = (activity === "walk" && frame%2 === 1) || (activity === "idle" && frame === 1) ? -1 : 0;
  if (activity === "sleep") {
    pixel(4, 14, 16, 5, appearance.trousers);
    pixel(9, 12, 11, 5, appearance.shirt);
    pixel(3, 11, 7, 6, appearance.skin);
    pixel(2, 10, 7, 3, appearance.hair);
    pixel(5, 14, 3, 1, "#5a413c");
    pixel(11, 12, 6, 1, frame%2 ? "#d3bd8d" : appearance.shirt);
    return;
  }
  if (seated) {
    pixel(7, 16, 11, 5, "#655648");
    pixel(8, 20, 2, 3, "#51493d");
    pixel(16, 20, 2, 3, "#51493d");
  }
  const bodyY = (seated ? 12-(frame === 1 ? 1 : 0) : 11)+lift;
  pixel(8, bodyY+5, 4, seated ? 4 : 5+stride, appearance.trousers);
  pixel(13, bodyY+5, 4, seated ? 4 : 5-stride, appearance.trousers);
  pixel(7, bodyY+9+stride, 5, 2, "#343c3e");
  pixel(13, bodyY+9-stride, 5, 2, "#343c3e");
  pixel(7, bodyY, 11, 7, appearance.shirt);
  pixel(8, bodyY, 2, 6, "#ffffff20");
  const handsUp = activity === "work" || activity === "eat" || (activity === "talk" && frame%2 === 1);
  const handY = handsUp ? bodyY+1-frame%2 : bodyY+4;
  pixel(5, bodyY+1, 3, 5, appearance.shirt);
  pixel(17, bodyY+1, 3, 5, appearance.shirt);
  pixel(5, handY+stride, 3, 3, appearance.skin);
  pixel(18, handY-stride, 2, 3, appearance.skin);
  const headY = 3+lift+(seated ? 1 : 0);
  pixel(8, headY, 9, 9, appearance.skin);
  pixel(7, headY+3, 1, 3, appearance.skin);
  pixel(17, headY+3, 1, 3, appearance.skin);
  pixel(7, headY-1, 11, 4, appearance.hair);
  pixel(9, headY-2, 7, 1, appearance.hair);
  pixel(8, headY-1, 7, 1, "#ffffff25");
  if (appearance.style === "long") {
    pixel(7, headY+1, 2, 10, appearance.hair);
    pixel(16, headY+1, 2, 10, appearance.hair);
  }
  if (facing === "north") pixel(8, headY+2, 9, 5, appearance.hair);
  else {
    const eyeX = facing === "west" ? 9 : 14;
    const blink = activity === "idle" && frame === 3;
    pixel(eyeX, headY+5, blink ? 2 : 1, 1, "#433831");
    if (facing === "south") pixel(10, headY+5, blink ? 2 : 1, 1, "#433831");
    pixel(12, headY+8, activity === "talk" && frame%2 ? 2 : 1, 1, "#9d6251");
    if (appearance.glasses) {
      pixel(eyeX-1, headY+4, 3, 1, "#524c49");
      pixel(eyeX-1, headY+6, 3, 1, "#524c49");
      if (facing === "south") pixel(9, headY+4, 7, 1, "#524c49");
    }
    if (facing === "east") pixel(7, headY+2, 3, 5, appearance.hair);
    if (facing === "west") pixel(15, headY+2, 3, 5, appearance.hair);
  }
  if (appearance.style === "cap") {
    pixel(7, headY-2, 11, 4, "#c2a673");
    pixel(facing === "west" ? 4 : 15, headY+1, 6, 2, "#8b7756");
  }
  if (activity === "eat") {
    pixel(16, bodyY+1, 4, 3, "#e6bd76");
    pixel(16, bodyY+2, 4, 1, "#9d6747");
  }
}

export function createCharacterAtlas(appearance: Appearance) {
  const canvas = document.createElement("canvas");
  canvas.width = 16*SPRITE_SIZE;
  canvas.height = activities.length*SPRITE_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  activities.forEach((activity, row) => directions.forEach((direction, column) => {
    for (let frame = 0; frame < 4; frame++) {
      ctx.save();
      ctx.translate((column*4+frame)*SPRITE_SIZE, row*SPRITE_SIZE);
      paintFrame(ctx, appearance, activity, direction, frame);
      ctx.restore();
    }
  }));
  return canvas;
}

export function drawAtlasCharacter(ctx: CanvasRenderingContext2D, atlas: HTMLCanvasElement,
  x: number, y: number, activity: CharacterActivity, facing: Facing, seconds: number, selected: boolean, reducedMotion: boolean) {
  const sample = animationSample(activity, facing, seconds, reducedMotion);
  ctx.fillStyle = selected ? "#f7dda2" : "#304f494f";
  ctx.fillRect(Math.round(x)-7, Math.round(y)-1, 14, 3);
  ctx.drawImage(atlas, sample.x, sample.y, SPRITE_SIZE, SPRITE_SIZE, Math.round(x)-12, Math.round(y)-22, SPRITE_SIZE, SPRITE_SIZE);
}
