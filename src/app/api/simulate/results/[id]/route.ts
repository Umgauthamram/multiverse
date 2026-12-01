import { getDb } from "@/lib/db/mongodb";
import { FinaleReportSchema } from "@/lib/ai/agents/narratorAgent";
import { storedOutcomeSchema } from "@/lib/theater/sessionResults";

// Same session-ID lookup as the existing read-only history stream. No dispatch,
// provider calls or report generation: only persisted, public result fields.
export async function GET(_request: Request, {params}:{params:Promise<{id:string}>}) {
  const {id:sessionId} = await params;
  const headers = {"Cache-Control":"private, no-store"};
  try {
    const db = await getDb();
    const session = await db.collection("simulations").findOne({sessionId},{projection:{status:1,finaleReport:1}});
    if (!session) return Response.json({error:"Session not found"},{status:404,headers});
    const timelines = await db.collection("timelines").find({sessionId},{projection:{timelineId:1,totalQuartersCompleted:1,finalSavings:1,finalStats:1}}).toArray();
    const report = FinaleReportSchema.safeParse(session.finaleReport);
    return Response.json({sessionId,status:session.status,report:report.success ? report.data : null,
      outcomes:timelines.flatMap(value => {const result = storedOutcomeSchema.safeParse(value); return result.success ? [result.data] : [];})},{headers});
  } catch { return Response.json({error:"Stored results are temporarily unavailable"},{status:503,headers}); }
}
