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
function tree(b: Brush) {
  b(2, 13, 13, 2, "#6b8958"); b(6, 10, 5, 6, "#594b3b"); b(8, 11, 2, 5, "#957143");
  crown.forEach((line, y) => [...line].forEach((c, x) => { if (leaves[c]) b(x, y, 1, 1, leaves[c]); }));
}

function furniture(tile: string, b: Brush) {
  switch (tile) {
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
  }
}

export function paintVillage(ctx: CanvasRenderingContext2D, tiles: readonly string[] = village) {
  ctx.canvas.width = tiles[0].length * TILE;
  ctx.canvas.height = tiles.length * TILE;
  tiles.forEach((row, y) => [...row].forEach((tile, x) => {
    const b = brush(ctx, x * TILE, y * TILE);
    const noise = (x * 31 + y * 17) % 13;
    if ("T,g".includes(tile)) {
      b(0, 0, 16, 16, "#93ad6a"); b(noise, 3, 2, 1, "#829e60"); b(14-noise, 12, 2, 1, "#a8bb75");
      if (tile === "T") tree(b);
      if (tile === "g") {
        b(3, 9, 1, 3, "#678c52"); b(2, 8, 3, 2, "#f6db9c");
        b(10, 5, 1, 3, "#68884f"); b(9, 4, 3, 2, "#e8a388"); b(11, 9, 2, 1, "#668c57");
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
      b(0, 0, 16, 16, "#6d5045"); b(0, 4, 16, 9, "#d7b58c"); b(0, 0, 16, 3, "#a36451");
      b(1, 0, 14, 1, "#cc8b69"); b(1, 12, 14, 2, "#b59071"); b(0, 13, 16, 2, "#87644f");
      if (y === 2 && x % 3 === 1) {
        b(3, 4, 10, 8, "#72584a"); b(4, 5, 8, 5, "#9cc3ba"); b(7, 5, 1, 5, "#f1d8ac"); b(2, 11, 12, 2, "#a67b57");
      }
    } else {
      b(0, 0, 16, 16, "#d8b388");
      for (const dy of [0, 5, 10, 15]) {
        b(0, dy, 16, 1, "#c19c77"); b((dy + x % 3 * 3) % 16, dy, 1, 4, "#c19c77");
      }
      if (tile === "r") {
        b(0, 0, 16, 16, "#bc8069");
        if (tiles[y-1]?.[x] !== "r") b(0,1,16,2,"#e4b68b");
        if (tiles[y+1]?.[x] !== "r") b(0,13,16,2,"#e4b68b");
        if (row[x-1] !== "r") b(1,0,2,16,"#e4b68b");
        if (row[x+1] !== "r") b(13,0,2,16,"#e4b68b");
        b(6,7,4,2,"#daab82"); b(7,6,2,4,"#daab82");
      } else furniture(tile, b);
    }
  }));
}

export function paintPerson(ctx: CanvasRenderingContext2D, x: number, y: number, shirt: string,
  dx: number, dy: number, step: number, selected: boolean) {
  const b = brush(ctx, x - 6, y - 17);
  b(0, 16, 12, 2, selected ? "#fff2a8" : "#687353");
  b(3, 12, 3, 4 + step, "#3b4551"); b(7, 12, 3, 5-step, "#3b4551");
  b(2, 8, 9, 6, shirt); b(1, 10, 2, 3, "#d5a076"); b(10, 10, 2, 3, "#d5a076");
  b(3, 2, 7, 7, "#edba8b"); b(2, 1, 8, 3, "#51403d"); b(3, 0, 6, 1, "#51403d");
  b(3, 1, 5, 1, "#826051");
  if (dy < 0) b(2, 3, 8, 4, "#5e4942");
  else {
    b(dx > 0 ? 2 : 9, 3, 2, 3, "#51403d");
    b(dx < 0 ? 3 : 8, 5, 1, 1, "#51403d");
    if (!dx) b(4, 5, 1, 1, "#51403d");
  }
}
