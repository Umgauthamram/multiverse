import { beforeEach,describe,expect,it,vi } from "vitest";
import { GET } from "@/app/api/simulate/results/[id]/route";
import * as mongodb from "@/lib/db/mongodb";
import type { Db } from "mongodb";

describe("read-only stored session results", () => {
  beforeEach(() => vi.restoreAllMocks());
  function database(session:unknown,rows:unknown[] = []) {
    const findOne = vi.fn().mockResolvedValue(session);
    const find = vi.fn().mockReturnValue({toArray:vi.fn().mockResolvedValue(rows)});
    vi.spyOn(mongodb,"getDb").mockResolvedValue({collection:vi.fn(() => ({findOne,find}))} as unknown as Db);
    return {findOne,find};
  }
  const request = () => GET(new Request("http://localhost/api/simulate/results/session"),{params:Promise.resolve({id:"session"})});
  it("returns only validated public fields with no-store caching and session-scoped queries", async () => {
    const db = database({status:"completed",userId:"private",finaleReport:{invalid:true}},[
      {timelineId:"S1",totalQuartersCompleted:20,finalSavings:0,finalStats:{happiness:0,health:1,relationships:2,career:3},secret:"private"},
      {timelineId:"bad",finalSavings:"not numeric"},
    ]);
    const response = await request();
    const value = await response.json();
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(value).toMatchObject({sessionId:"session",report:null,outcomes:[{finalSavings:0}]});
    expect(value.outcomes).toHaveLength(1);
    expect(JSON.stringify(value)).not.toContain("private");
    expect(db.findOne.mock.calls[0][0]).toEqual({sessionId:"session"});
    expect(db.find.mock.calls[0][0]).toEqual({sessionId:"session"});
  });
  it("keeps missing sessions explicit", async () => {database(null);expect((await request()).status).toBe(404);});
  it("returns the saved narrator report without generating a replacement", async () => {
    const report = {
      executiveReflection:"Recorded session reflection with a concrete discussion of the available trade-offs.",
      pathAOverallSummary:"Path A reflects the recorded career and health trade-offs.",pathBOverallSummary:"Path B reflects the recorded balance and relationship trade-offs.",
      rankedFutures:[{rank:1,timelineId:"S1",path:"A",personaSeed:"bold",score:50,headline:"Recorded trade-offs",tradeoffSummary:"This reflects the saved session outcome."}],
      pivotalDivergences:[1,2].map(month => ({title:"Recorded divergence",month,description:"A saved description of this divergence.",counterfactualComparison:"A saved comparison of the two recorded paths."})),
      regretHotspots:["health","career"].map(category => ({category,severity:"low",affectedPaths:["A"],insight:"Recorded insight",mitigationAdvice:"Recorded advice"})),
    };
    database({status:"completed",finaleReport:report});
    const value = await (await request()).json();
    expect(value.report?.executiveReflection).toBe(report.executiveReflection);
  });
  it("returns a recoverable error when storage is unavailable", async () => {
    vi.spyOn(mongodb,"getDb").mockRejectedValue(new Error("offline"));
    expect((await request()).status).toBe(503);
  });
});
