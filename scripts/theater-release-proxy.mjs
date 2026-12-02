import http from "node:http";
import { mkdirSync,appendFileSync,writeFileSync } from "node:fs";
import { sessionId,metadata,quarters,endings,outcomes,report } from "../tests/fixtures/releaseSession.mjs";

// Opt-in loopback harness. No database or provider credentials are read.
const target = new URL(process.env.THEATER_RELEASE_UPSTREAM ?? "http://127.0.0.1:3131");
if (!["127.0.0.1","localhost"].includes(target.hostname)) throw new Error("Release upstream must be loopback");
const folder = new URL("../.tmp/theater-release/",import.meta.url);
mkdirSync(folder,{recursive:true});
for (const name of ["requests.jsonl","stream.txt"]) writeFileSync(new URL(name,folder),"");
const log = value => appendFileSync(new URL("requests.jsonl",folder),JSON.stringify(value)+"\n");
let connections = 0;
const json = (res,value,status = 200) => {res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(value));};
const server = http.createServer((req,res) => {
  const url = new URL(req.url,"http://127.0.0.1:3132");
  log({method:req.method,path:url.pathname,query:url.search});
  if (url.pathname === "/api/simulate/start") {req.resume();json(res,{sessionId,success:true});return;}
  if (req.method !== "GET" && req.method !== "HEAD") {req.resume();json(res,{error:"Release harness blocks writes"},405);return;}
  if (url.pathname === `/api/simulate/stream/${sessionId}`) {
    connections++;
    res.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-store"});
    const send = (event,data) => {
      const wire = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
      appendFileSync(new URL("stream.txt",folder),wire);res.write(wire);
    };
    if (connections === 1) {
      send("scene",{cursor:"fixture-1",lines:[],operations:[...metadata,...quarters[4]]});
      send("scene_history",{status:"running"});
    } else {
      send("scene",{cursor:"fixture-2",lines:[],operations:[...metadata,...quarters.flat().reverse(),...endings]});
      send("scene_history",{status:"completed"});
    }
    res.end();return;
  }
  if (url.pathname === `/api/simulate/results/${sessionId}`) {json(res,{sessionId,status:"completed",outcomes,report});return;}
  if (url.pathname.startsWith("/api/simulate/")) {json(res,{error:"Release harness blocks simulation services"},405);return;}
  const upstream = http.request(new URL(req.url,target),{method:req.method,headers:{...req.headers,host:target.host}},response => {res.writeHead(response.statusCode,response.headers);response.pipe(res);});
  upstream.on("error",() => json(res,{error:"Production app unavailable"},502));req.pipe(upstream);
});
server.listen(3132,"127.0.0.1",() => console.log("Controlled release harness: http://127.0.0.1:3132"));
