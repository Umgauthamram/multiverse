export class RenderMetrics {
  private cpu:number[] = [];
  private frames:number[] = [];
  add(cpu:number,frame:number) {
    if (!Number.isFinite(cpu) || cpu < 0 || frame <= 0 || frame > 250) return;
    this.cpu.push(cpu);this.frames.push(frame);
    if (this.cpu.length > 600) {this.cpu.shift();this.frames.shift();}
  }
  snapshot() {
    const percentile = (values:number[],part:number) => [...values].sort((a,b) => a-b)[Math.max(0,Math.ceil(values.length*part)-1)] ?? 0;
    return {samples:this.cpu.length,cpuP50:percentile(this.cpu,.5),cpuP95:percentile(this.cpu,.95),cpuP99:percentile(this.cpu,.99),frameP95:percentile(this.frames,.95)};
  }
}
