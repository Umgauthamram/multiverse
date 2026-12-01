import { afterEach, describe, expect, it, vi } from "vitest";
import { animationSample, appearanceFor, characterClips, createCharacterAtlas, facingFor, SPRITE_SIZE } from "@/lib/theater/characterAtlas";

afterEach(() => vi.unstubAllGlobals());

describe("character animation atlas", () => {
  it("reconstructs frames at any seek time and freezes every clip for reduced motion", () => {
    for (const activity of Object.keys(characterClips) as (keyof typeof characterClips)[]) {
      for (const facing of ["north", "east", "south", "west"] as const) {
        const sample = animationSample(activity, facing, 17.45);
        expect(animationSample(activity, facing, 17.45)).toEqual(sample);
        expect(animationSample(activity, facing, 100, true)).toEqual(animationSample(activity, facing, 0));
        expect(sample.x+SPRITE_SIZE).toBeLessThanOrEqual(16*SPRITE_SIZE);
        expect(sample.y+SPRITE_SIZE).toBeLessThanOrEqual(8*SPRITE_SIZE);
      }
    }
    expect(facingFor(-1, 0)).toBe("west");
    expect(facingFor(1, 0)).toBe("east");
    expect(facingFor(0, -1)).toBe("north");
    expect(facingFor(0, 1)).toBe("south");
  });

  it("keeps every painted pixel inside its atlas frame so adjacent clips cannot bleed", () => {
    let rectangles = 0;
    const ctx = {
      fillStyle: "",
      save() {},
      restore() {},
      translate() {},
      fillRect(x: number, y: number, w: number, h: number) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x+w).toBeLessThanOrEqual(SPRITE_SIZE);
        expect(y+h).toBeLessThanOrEqual(SPRITE_SIZE);
        expect([x,y,w,h].every(Number.isInteger)).toBe(true);
        rectangles++;
      },
    };
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => ctx, width: 0, height: 0 }) });
    const atlas = createCharacterAtlas(appearanceFor("CIPHER"));
    expect(atlas.width).toBe(384);
    expect(atlas.height).toBe(192);
    expect(rectangles).toBeGreaterThan(1000);
  });

  it("keeps appearance stable per actor and distinct across the nine agents", () => {
    const ids = ["RONIN","SAGE","CIPHER","MUSE","ATLAS","FORGE","ECHO","SPARK","NEXUS"];
    const appearances = ids.map(id => appearanceFor(id));
    expect(new Set(appearances.map(a => JSON.stringify(a))).size).toBe(9);
    expect(appearanceFor("S1")).toEqual(appearanceFor("S1"));
  });
});
