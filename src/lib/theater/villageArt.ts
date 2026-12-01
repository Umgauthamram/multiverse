import { TILE, village } from "./village";

type Brush = (x: number, y: number, w: number, h: number, color: string) => void;
function brush(ctx: CanvasRenderingContext2D, x: number, y: number): Brush {
  return (dx, dy, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x + dx), Math.round(y + dy), w, h);
  };
}

// Original pixel masks, painted back to front. Dots leave the ground visible.
const crown = [
  "......ddddd.....", "....dmmmmmmdd...", "...dmmllmmmmmd..", "..dmllllllmmmmd.",
  ".dmmlllhlllmmmd.", ".dmlllhhllmmmmd.", "dmmmllllmmmmmmmd", "dmmllmmmmmlmmmmd",
  "dmmmmmllmlllmmmd", ".dmmlllllllmmmd.", "..dmmmmmlmmmmd..", "...dddmmmmmdd...",
  "......ddddd.....",
];
const leaves: Record<string, string> = { d: "#314d47", m: "#407059", l: "#649354", h: "#94ad61" };
function tree(b: Brush, orchard: boolean) {
  b(2, 13, 13, 2, "#6b8958"); b(6, 10, 5, 6, "#594b3b"); b(8, 11, 2, 5, "#957143");
  crown.forEach((line, y) => [...line].forEach((c, x) => { if (leaves[c]) b(x, y, 1, 1, leaves[c]); }));
  if (orchard) {
    for (const [x,y] of [[4,5],[10,7],[7,10]]) { b(x,y,2,2,"#c97650"); b(x,y,1,1,"#e7b36f"); }
  }
}

export interface VillagePalette {
  grass: string;
  grassLight: string;
  roof: string;
  roofLight: string;
  wall: string;
  floor: string;
  rug: string;
  flowers: string;
  orchard: boolean;
}
export const villagePalettes: Record<string, VillagePalette> = {
  S1: { grass: "#96ad70", grassLight: "#b0c081", roof: "#a85d51", roofLight: "#d88e6a", wall: "#dfc49b", floor: "#d5b28b", rug: "#b77968", flowers: "#ecb2a0", orchard: false },
  S2: { grass: "#94aa68", grassLight: "#acbd7a", roof: "#788d81", roofLight: "#a6b69b", wall: "#e6d0aa", floor: "#d5bd95", rug: "#829b88", flowers: "#f1cf83", orchard: true },
  S3: { grass: "#85a77e", grassLight: "#a4bc8e", roof: "#5d8193", roofLight: "#8faeb3", wall: "#d4d0b4", floor: "#c6b49c", rug: "#7e9fa4", flowers: "#c3b7d1", orchard: false },
  S4: { grass: "#869d68", grassLight: "#a4b57b", roof: "#806b5b", roofLight: "#b39977", wall: "#d3b895", floor: "#c6a77f", rug: "#9b8c62", flowers: "#e3c18e", orchard: false },
  HQ: { grass: "#91aa75", grassLight: "#adbf8a", roof: "#546f72", roofLight: "#8ca7a0", wall: "#d8cfb2", floor: "#cbbd9d", rug: "#819a91", flowers: "#e4c996", orchard: false },
};

function furniture(tile: string, b: Brush) {
  switch (tile) {
    case "H":
      b(1,3,14,11,"#577b7a"); b(2,2,12,10,"#d6e3cf"); b(3,3,5,8,"#a3c8bf");
      b(10,4,2,6,"#608e9c"); b(8,6,6,2,"#608e9c"); b(2,13,2,2,"#665647"); b(12,13,2,2,"#665647"); break;
    case "G":
      b(1,4,14,10,"#73583f"); b(2,2,12,10,"#c7a373");
      for (let y=0;y<4;y++) for (let x=0;x<4;x++) b(4+x*2,3+y*2,2,2,(x+y)%2 ? "#537e70" : "#ead9ae");
      b(2,13,2,2,"#665647"); b(12,13,2,2,"#665647"); break;
    case "B":
      b(1, 1, 14, 15, "#674d42"); b(2, 3, 12, 13, "#e4c7a1");
      b(3, 4, 10, 5, "#fff0cc"); b(2, 10, 12, 6, "#779ba1"); b(3, 11, 10, 1, "#aac5bc"); break;
    case "b":
      b(1, 0, 14, 13, "#674d42"); b(2, 0, 12, 10, "#779ba1"); b(2, 8, 12, 2, "#aac5bc");
      b(1, 12, 2, 3, "#674d42"); b(13, 12, 2, 3, "#674d42"); break;
    case "L":
      b(1, 1, 14, 14, "#63493e");
      for (const y of [3, 9]) {
        ["#ac6855", "#e3bb79", "#668880", "#8c9f65"].forEach((c, i) => b(2 + 3*i, y, 2, 4, c));
        b(1, y+4, 14, 1, "#bb915f");
      }
      break;
    case "D":
      b(1, 6, 14, 7, "#724e40"); b(1, 5, 14, 5, "#c38e62"); b(2, 12, 2, 3, "#5e4c40");
      b(12, 12, 2, 3, "#5e4c40"); b(4, 1, 8, 6, "#374954"); b(5, 2, 6, 3, "#91c4b5");
      b(6, 8, 5, 1, "#525563"); break;
    case "K":
      b(0, 4, 16, 9, "#a47755"); b(0, 3, 16, 5, "#ead4ae"); b(2, 4, 6, 3, "#869f9a");
      b(11, 4, 3, 3, "#625a52"); b(2, 9, 4, 1, "#614c3d"); break;
    case "P":
      b(5, 9, 7, 5, "#ac6950"); b(4, 8, 9, 2, "#d99c6c"); b(7, 3, 2, 6, "#526e4c");
      b(3, 3, 4, 3, "#648c58"); b(5, 5, 4, 2, "#487256"); b(9, 2, 4, 4, "#7a9c63"); break;
    case "F":
      b(1,3,14,10,"#587b7d"); b(2,2,12,3,"#91aaa0"); b(3,6,10,5,"#72918a");
      b(1,5,2,8,"#486b70"); b(13,5,2,8,"#486b70"); b(3,13,2,2,"#5b4b40"); b(11,13,2,2,"#5b4b40"); break;
    case "O":
      b(2,3,12,9,"#835e47"); b(2,2,12,8,"#cda26c"); b(3,2,10,1,"#ecd09b");
      b(4,12,2,3,"#614a3c"); b(10,12,2,3,"#614a3c"); b(6,4,4,4,"#e9dfba");
      b(7,5,2,2,"#987052"); break;
    case "C":
      b(4,3,8,8,"#715544"); b(5,2,6,3,"#b28e60"); b(5,8,6,4,"#b89b71");
      b(4,12,2,3,"#654e3e"); b(10,12,2,3,"#654e3e"); break;
  }
}

export function paintVillage(ctx: CanvasRenderingContext2D, tiles: readonly string[] = village,
  paletteAt: (x: number, y: number) => VillagePalette = () => villagePalettes.S1) {
  ctx.canvas.width = tiles[0].length * TILE;
  ctx.canvas.height = tiles.length * TILE;
  tiles.forEach((row, y) => [...row].forEach((tile, x) => {
    const b = brush(ctx, x * TILE, y * TILE);
    const palette = paletteAt(x, y);
    const noise = (x * 31 + y * 17) % 13;
    if ("T,g".includes(tile)) {
      b(0, 0, 16, 16, palette.grass); b(noise, 3, 2, 1, "#829e60"); b(14-noise, 12, 2, 1, palette.grassLight);
      if (tile === "T") tree(b, palette.orchard);
      if (tile === "g") {
        b(3, 9, 1, 3, "#678c52"); b(2, 8, 3, 2, "#f6db9c");
        b(10, 5, 1, 3, "#68884f"); b(9, 4, 3, 2, palette.flowers); b(11, 9, 2, 1, "#668c57");
      }
    } else if (tile === "~") {
      b(0, 0, 16, 16, "#74a7a1");
      if (tiles[y-1]?.[x] !== "~") { b(0,0,16,2,"#697e55"); b(1,2,14,1,"#c3c692"); }
      if (row[x-1] !== "~") b(0,0,2,16,"#84995f");
      if (tiles[y+1]?.[x] !== "~") b(0,14,16,2,"#a9bb7f");
      b(noise, 5, 4, 1, "#9cc4b6"); b(12-noise, 11, 4, 1, "#649a97");
    } else if ("=+".includes(tile)) {
      b(0, 0, 16, 16, "#ceba90");
      for (const dy of [0, 8]) {
        b(dy === 0 ? 2 : 6, dy+1, 8, 5, "#dbcaa3"); b(dy === 0 ? 3 : 7, dy+6, 7, 1, "#b9a784");
      }
    } else if (tile === "#") {
      b(0, 0, 16, 16, "#6d5045"); b(0, 4, 16, 9, palette.wall); b(0, 0, 16, 3, palette.roof);
      b(0, 0, 16, 1, palette.roofLight); b(0, 12, 16, 2, "#b59071"); b(0, 13, 16, 2, "#87644f");
      if (tiles[y-1]?.[x] !== "#" && x % 3 === 1) {
        b(3, 4, 10, 8, "#72584a"); b(4, 5, 8, 5, "#9cc3ba"); b(7, 5, 1, 5, "#f1d8ac"); b(2, 11, 12, 2, "#a67b57");
      }
    } else {
      b(0, 0, 16, 16, palette.floor);
      for (const dy of [0, 5, 10, 15]) {
        b(0, dy, 16, 1, "#c19c77"); b((dy + x % 3 * 3) % 16, dy, 1, 4, "#c19c77");
      }
      if (tile === "r") {
        b(0, 0, 16, 16, palette.rug);
        if (tiles[y-1]?.[x] !== "r") b(0,1,16,2,"#e4b68b");
        if (tiles[y+1]?.[x] !== "r") b(0,13,16,2,"#e4b68b");
        if (row[x-1] !== "r") b(1,0,2,16,"#e4b68b");
        if (row[x+1] !== "r") b(13,0,2,16,"#e4b68b");
        b(6,7,4,2,"#daab82"); b(7,6,2,4,"#daab82");
      } else furniture(tile, b);
    }
  }));
}
