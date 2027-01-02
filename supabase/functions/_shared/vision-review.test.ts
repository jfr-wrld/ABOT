import { it, expect, vi } from "vitest";
import { visionHandler } from "./vision-review";
import { movements } from "../../../src/lib/vision/tracker";

const frame = "data:image/jpeg;base64,/9j/AA==";
const input = { exercise:"push-up", consent:true, frames:[frame,frame,frame], range:90, outMs:800, backMs:700, lang:"id" };
const post = (body: unknown, token = "Bearer test") => new Request("https://example.invalid", {
  method:"POST",headers:{authorization:token,"content-type":"application/json"},body:JSON.stringify(body),
});
const user = async () => "test";
const ok = { observation:"Observation",cue:"range" };
const success = () => Response.json({ choices:[{message:{content:JSON.stringify(ok)}}] });

it("authenticates and rejects missing consent, invalid images, excess bytes and arbitrary instructions", async()=>{
  const send = vi.fn(async()=>success());
  const handle = visionHandler({zaiKey:"test",user,send});
  expect((await handle(post(input,""))).status).toBe(401);
  expect((await visionHandler({zaiKey:"test",user:async()=>undefined,send})(post(input))).status).toBe(401);
  expect((await visionHandler({user,send})(post(input))).status).toBe(503);
  for (const patch of [{consent:false},{exercise:"custom"},{frames:[frame]},{range:181},
    {frames:[frame,frame,"https://example.invalid"]},{lang:"prompt"}]) {
    expect((await handle(post({...input,...patch}))).status).toBe(400);
  }
  expect((await handle(post({frames:["x".repeat(550001)]}))).status).toBe(413);
  expect(send).not.toHaveBeenCalled();
});

it("uses one legacy Z.ai request, strips unrelated fields and blocks bursts", async()=>{
  const send = vi.fn<typeof fetch>(async () => success());
  const handle = visionHandler({zaiKey:"test",user,send});
  const res = await handle(post({...input,email:"private@example.com",video:"private-data",model:"other"}));
  expect(await res.json()).toEqual({observation:ok.observation, cue:expect.stringContaining("sudut sendi")});
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect((await handle(post(input))).status).toBe(429);
  expect(send).toHaveBeenCalledTimes(1);
  const [url,options] = send.mock.calls[0];
  expect(url).toBe("https://api.z.ai/api/paas/v4/chat/completions");
  const payload = JSON.parse(String(options?.body));
  expect(payload.model).toBe("glm-4.6v-flash");
  expect(payload.messages[1].content.filter((v:{type:string})=>v.type==="image_url")).toHaveLength(3);
  expect(options?.body).not.toContain("private");
  expect(options?.body).toContain("Indonesian");
});

it("supports all locally tracked movements, fails closed on bad output and never sends legacy images to Mistral", async()=>{
  for(const exercise of Object.keys(movements)){
    const handle = visionHandler({zaiKey:"test",user,send:async()=>success()});
    expect((await handle(post({...input,exercise}))).status).toBe(200);
  }
  for(const status of [200,429,500]){
    const send = vi.fn(async()=>new Response("invalid",{status}));
    const handle = visionHandler({zaiKey:"test",user,send});
    expect((await handle(post(input))).status).toBe(status===429?429:502);
    expect(send).toHaveBeenCalledTimes(1);
  }
});

it("distinguishes provider rate limits from cooldown without echoing sensitive messages", async () => {
  const handle = visionHandler({zaiKey:"test",user,send:async()=>Response.json({
    error:{code:"1302",message:"private upstream details"},
  },{status:429})});
  expect(await (await handle(post(input))).json()).toEqual({reason:"provider_1302"});
  expect(await (await handle(post(input))).json()).toEqual({reason:"cooldown"});
});

it("replaces unexpected free-form coaching with a camera visibility check", async () => {
  const handle = visionHandler({zaiKey:"test",user,send:async()=>Response.json({
    choices:[{message:{content:JSON.stringify({observation:"Test",cue:"unverified advice"})}}],
  })});
  expect(await (await handle(post(input))).json()).toEqual({observation:"Test",cue:expect.stringContaining("terlihat")});
});

const current = { consent:"mistral-zai-v1", frames:input.frames, exercise:input.exercise, lang:input.lang };
const keys = { mistralKey:"primary", zaiKey:"backup", user };
const conversation = (content:unknown) => Response.json({outputs:[{role:"assistant",content}]});

it("sends each of the 15 exercises only to Mistral when it succeeds",async()=>{
  expect(Object.keys(movements)).toHaveLength(15);
  for (const exercise of Object.keys(movements)) {
    const send = vi.fn<typeof fetch>(async()=>conversation([{type:"text",text:JSON.stringify(ok)}]));
    const res = await visionHandler({...keys,send})(post({...current,exercise,range:90,model:"other",email:"private"}));
    expect(await res.json()).toEqual({observation:ok.observation,cue:expect.stringContaining("sudut")});
    expect(send).toHaveBeenCalledTimes(1);
    const [url,opts] = send.mock.calls[0];
    expect(url).toBe("https://api.mistral.ai/v1/conversations");
    expect(new Headers(opts?.headers).get("authorization")).toBe("Bearer primary");
    const body = JSON.parse(String(opts?.body));
    expect(body).toMatchObject({model:"mistral-medium-2604",store:false,completion_args:{max_tokens:320}});
    expect(body.inputs[0].content.slice(1)).toEqual(input.frames.map(image_url=>({type:"image_url",image_url})));
    expect(body.inputs[0].content[0].text).toContain(exercise);
    expect(opts?.body).not.toMatch(/private|90 degrees|backup/);
  }
});

it("accepts plain text output and keeps older app consent limited to Z.ai",async()=>{
  const send=vi.fn<typeof fetch>(async()=>conversation(JSON.stringify(ok)));
  expect((await visionHandler({...keys,send})(post(current))).status).toBe(200);
  send.mockResolvedValueOnce(success());
  expect((await visionHandler({...keys,send})(post(input))).status).toBe(200);
  expect(send.mock.calls[1][0]).toBe("https://api.z.ai/api/paas/v4/chat/completions");
  expect((await visionHandler({mistralKey:"primary",user,send})(post(input))).status).toBe(503);
  expect((await visionHandler({...keys,send})(post({...current,consent:"unknown"}))).status).toBe(400);
  expect(send).toHaveBeenCalledTimes(2);
});

it("falls back once on upstream errors, timeout or unusable output",async()=>{
  for(const failure of [
    ...[401,402,429,503].map(status=>async()=>new Response("provider details",{status})),
    async()=>{throw new DOMException("timeout","TimeoutError");},
    async()=>new Response("bad JSON"), async()=>conversation("invalid"), async()=>conversation("{}"),
    async()=>conversation(JSON.stringify({...ok,observation:" "})),
  ]){
    const send=vi.fn<typeof fetch>(async()=>success()).mockImplementationOnce(failure);
    const handle=visionHandler({...keys,send});
    expect((await handle(post(current))).status).toBe(200);
    expect((await handle(post(current))).status).toBe(429);
    expect(send).toHaveBeenCalledTimes(2);
    const [url,opts]=send.mock.calls[1];
    expect(url).toBe("https://api.z.ai/api/paas/v4/chat/completions");
    expect(new Headers(opts?.headers).get("authorization")).toBe("Bearer backup");
    expect(JSON.parse(String(opts?.body)).messages[1].content.slice(1)).toEqual(
      current.frames.map(url=>({type:"image_url",image_url:{url}})));
  }
});

it("stops on cancellation, missing keys and final provider failure",async()=>{
  const req=post(current);
  const controller=new AbortController();
  const send=vi.fn<typeof fetch>(async()=>{controller.abort();throw new Error("cancelled");});
  expect((await visionHandler({...keys,send})(new Request(req,{signal:controller.signal}))).status).toBe(502);
  expect(send).toHaveBeenCalledTimes(1);
  send.mockImplementation(async()=>Response.json({error:{code:1305,message:"private"}},{status:429}));
  const res=await visionHandler({...keys,send})(post(current));
  expect(res.status).toBe(429);
  expect(await res.json()).toEqual({reason:"provider_1305"});
  expect(send).toHaveBeenCalledTimes(3);
  expect((await visionHandler({user,send})(post(current))).status).toBe(503);
  expect(send).toHaveBeenCalledTimes(3);
  send.mockResolvedValueOnce(success());
  expect((await visionHandler({user,send,zaiKey:"backup"})(post(current))).status).toBe(200);
  expect(send.mock.calls[3][0]).toContain("api.z.ai");
});
