import { existsSync,readFileSync,readdirSync,statSync,writeFileSync } from "node:fs";
import { resolve,join,sep } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..",import.meta.url));
const logPath = join(root,".tmp","theater-release","requests.jsonl");
const requests = readFileSync(logPath,"utf8").trim().split("\n").map(line => JSON.parse(line));
const api = requests.filter(request => request.path.startsWith("/api/simulate/"));
const assets = [...new Set(requests.filter(request => request.path.startsWith("/_next/static/")).map(request => request.path))];
let bytes = 0,gzipBytes = 0;
const unavailableAssets = [];
for (const asset of assets) {
  const file = resolve(root,".next",asset.slice("/_next/".length));
  if (!file.startsWith(resolve(root,".next","static")+sep)) throw new Error("Asset outside build directory");
  if (!existsSync(file)) {unavailableAssets.push(asset);continue;}
  bytes += statSync(file).size;gzipBytes += gzipSync(readFileSync(file)).length;
}
const walk = folder => readdirSync(folder,{withFileTypes:true}).flatMap(entry => entry.isDirectory() ? walk(join(folder,entry.name)) : [join(folder,entry.name)]);
const staticFiles = walk(join(root,".next","static"));
const summary = {
  apiRequests:api,
  starts:api.filter(request => request.method === "POST" && request.path === "/api/simulate/start").length,
  reconnects:api.filter(request => request.path.includes("/stream/") && request.query.includes("after=fixture-1")).length,
  unexpectedSimulationRequests:api.filter(request => !["/api/simulate/start","/api/simulate/stream/release-controlled-session","/api/simulate/results/release-controlled-session"].includes(request.path)).length,
  uniqueRequestedStaticAssets:assets.length,unavailableAssets,staticBytes:bytes,gzipEstimateBytes:gzipBytes,
  completeStaticArtifactBytes:staticFiles.reduce((sum,file) => sum+statSync(file).size,0),
  completeStaticGzipEstimateBytes:staticFiles.reduce((sum,file) => sum+gzipSync(readFileSync(file)).length,0),
  assetNote:"Request logs exclude browser-cache hits; gzip values are estimates, not measured cold transfer sizes.",
};
writeFileSync(join(root,".tmp","theater-release","summary.json"),JSON.stringify(summary,null,2));
console.log(JSON.stringify(summary,null,2));
