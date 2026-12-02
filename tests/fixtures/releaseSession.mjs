// Synthetic release fixture: never a user session or production simulation.
export const sessionId = "release-controlled-session";
const operation = (line,storyId,quarter,idx,quarterSize) => ({id:`${sessionId}/${storyId}/${quarter}/${idx}`,line,storyId,quarter,idx,...(quarterSize ? {quarterSize} : {})});
export const metadata = [operation(`@* BOOT sess=${sessionId} stories=4 quarters=2`,"*",0,0),
  ...[1,2,3,4].map((id,index) => operation(`@S${id} FORK opt=${id < 3 ? "A" : "B"} seed=${["bold","anxious","balanced","workaholic"][index]} label="${id < 3 ? "Accept $1.5M Seed" : "Stay Bootstrapped"}" loc="San Francisco, CA"`,`S${id}`,0,index+1))];
export const quarters = [1,2].flatMap(quarter => [1,2,3,4].map(id => {
  const cash = id === 1 ? 0 : id*100+quarter;
  const lines = [
    `@S${id}/Q${quarter} ROLL ev=${quarter === 2 ? "promotion" : "steady"} sev=${quarter === 2 ? "pos" : "neu"} title="Controlled quarter ${quarter}"`,
    `@S${id}/Q${quarter} CALC cash0=${cash} inc=0 exp=0 evc=0 cash1=${cash}`,
    `@S${id}/Q${quarter} THINK prov=fixture`,
    `@S${id}/Q${quarter} DELTA joy=0 hp=0 rel=0 car=0`,
    `@S${id}/Q${quarter} CLAMP joy=${id === 1 ? 0 : 60} hp=70 rel=80 car=90 hit=none`,
    `@S${id}/Q${quarter} STATUS st=plateau burn=0`,
    `@S${id}/Q${quarter} SAY who=you text="Controlled S${id} quarter ${quarter} diary."`,
    `@S${id}/Q${quarter} DONE`,
  ];
  return lines.map((line,idx) => operation(line,`S${id}`,quarter,idx,lines.length));
}));
export const endings = [...[1,2,3,4].map(id => operation(`@S${id} END cash=${id === 1 ? 0 : id*100+2} st=plateau`,`S${id}`,0,20+id)),operation("@* FINISH","*",0,30)];
export const outcomes = [1,2,3,4].map(id => ({timelineId:`S${id}`,totalQuartersCompleted:2,finalSavings:id === 1 ? 0 : id*100+2,finalStats:{happiness:id === 1 ? 0 : 60,health:70,relationships:80,career:90}}));
export const report = {
  executiveReflection:"Controlled fixture reflection. The stored report and playback use identical balances and final statistics.",
  pathAOverallSummary:"Controlled Path A summary from the stored fixture.",pathBOverallSummary:"Controlled Path B summary from the stored fixture.",
  rankedFutures:outcomes.map((row,index) => ({rank:index+1,timelineId:row.timelineId,path:index < 2 ? "A" : "B",personaSeed:"balanced",score:50,headline:`Controlled ${row.timelineId} outcome`,tradeoffSummary:"Stored fixture trade-offs; no provider was called."})),
  pivotalDivergences:[3,6].map(month => ({title:"Controlled divergence",month,description:"Controlled saved description of the recorded divergence.",counterfactualComparison:"Controlled comparison between the two stored paths."})),
  regretHotspots:["health","career"].map(category => ({category,severity:"low",affectedPaths:["A","B"],insight:"Controlled stored insight.",mitigationAdvice:"Controlled stored reflection advice."})),
};
