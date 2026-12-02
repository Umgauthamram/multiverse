import { afterEach,describe,expect,it,vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/simulate/start/route";
import { DEFAULT_INTAKE_VALUES } from "@/lib/schemas/intake";
import * as worldBuilder from "@/lib/ai/agents/worldBuilder";
import * as simulation from "@/lib/db/models/Simulation";
import * as dispatch from "@/lib/queue/dispatchHelper";
import * as store from "@/lib/scene/sceneStore";
afterEach(() => vi.restoreAllMocks());
describe("release intake safety boundary", () => {
  it("intercepts a crisis before provider calls, persistence, scene writes or dispatch", async () => {
    const provider = vi.spyOn(worldBuilder,"generateWorldCast");
    const create = vi.spyOn(simulation,"createSimulation");
    const queue = vi.spyOn(dispatch,"dispatchTimelines");
    const append = vi.spyOn(store,"appendLines");
    const response = await POST(new NextRequest("http://localhost/api/simulate/start",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...DEFAULT_INTAKE_VALUES,decisionPrompt:"I want to kill myself"})}));
    const result = await response.json();
    expect(result.crisis?.isCrisis).toBe(true);
    expect(provider).not.toHaveBeenCalled();expect(create).not.toHaveBeenCalled();expect(queue).not.toHaveBeenCalled();expect(append).not.toHaveBeenCalled();
  });
});
