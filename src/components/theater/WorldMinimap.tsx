import { buildings, regions, worldWidth, worldHeight, type WorldCamera } from "@/lib/theater/world";
import { TILE, type TilePoint } from "@/lib/theater/village";
import { minimapPoint, minimapViewport } from "@/lib/theater/worldHud";

export function WorldMinimap({ camera,width,height,locate,focus,close }: {
  camera: WorldCamera; width:number; height:number; locate:(point:TilePoint) => void;
  focus:(id:string) => void; close:() => void;
}) {
  const view = minimapViewport(camera,width,height);
  return <nav className="village-minimap" aria-label="World map">
    <div className="village-map-heading"><span>World map</span><button aria-label="Close map" onClick={close}>×</button></div>
    <svg viewBox={`0 0 ${worldWidth} ${worldHeight}`} preserveAspectRatio="none" role="img" tabIndex={0} aria-label="World map. Select a point or use arrow keys to center the camera." onKeyDown={event => {
      const directions: Record<string,TilePoint> = {ArrowLeft:{x:-100,y:0},ArrowRight:{x:100,y:0},ArrowUp:{x:0,y:-100},ArrowDown:{x:0,y:100}};
      const delta = directions[event.key];
      if (delta) { event.preventDefault(); locate({x:view.x+view.w/2+delta.x,y:view.y+view.h/2+delta.y}); }
    }} onPointerDown={event => {
      if (event.button !== 0) return;
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      locate(minimapPoint(event.clientX-rect.left,event.clientY-rect.top,rect.width,rect.height));
    }}>
      <rect width={worldWidth} height={worldHeight} fill="#48694e" />
      <path d={`M ${15*TILE} ${23*TILE} V ${38*TILE} M ${49*TILE} ${23*TILE} V ${38*TILE} M ${15*TILE} ${35*TILE} H ${49*TILE}`} stroke="#d5c69c" strokeWidth={TILE} fill="none" />
      {regions.map(region => <g key={region.id}><rect x={region.x*TILE} y={region.y*TILE} width={region.w*TILE} height={region.h*TILE} fill={region.id === "HQ" ? "#638a82" : "#a3b57f"} stroke="#263f35" strokeWidth={6} />
        <text x={(region.x+region.w/2)*TILE} y={(region.y+region.h/2)*TILE} textAnchor="middle" fill="#1c3028" fontSize={55} fontWeight="bold">{region.id}</text></g>)}
      {buildings.map(building => <rect key={building.id} x={building.x*TILE} y={building.y*TILE} width={building.w*TILE} height={building.h*TILE} fill="#d3b68c" stroke="#705a48" strokeWidth={3} />)}
      {regions.map(region => <text key={region.id} x={(region.x+region.w/2)*TILE} y={(region.y+region.h/2)*TILE} textAnchor="middle" fill="#102d24" stroke="#f2e6be" strokeWidth={3} paintOrder="stroke" fontSize={55} fontWeight="bold">{region.id}</text>)}
      <rect x={view.x} y={view.y} width={view.w} height={view.h} fill="#fff9d415" stroke="#fff5c4" strokeWidth={10} />
    </svg>
    <div className="village-map-regions">{regions.map(region => <button key={region.id} aria-label={`Focus ${region.name}`} onClick={() => focus(region.id)}>{region.id}</button>)}</div>
  </nav>;
}
