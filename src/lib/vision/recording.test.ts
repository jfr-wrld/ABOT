import { expect, it } from "vitest";
import { reportBuilder, sampleAt } from "./recording";
import { visionHistory } from "./history";
import type { Point } from "./tracker";
import type { WorkoutSession } from "@/types/workout";

function squat(bent: boolean) {
  const points: Point[] = [];
  points[23] = {visibility:1,x:0.5,y:0.2};
  points[25] = {visibility:1,x:0.5,y:0.5};
  points[27] = bent ? {visibility:1,x:0.8,y:0.5} : {visibility:1,x:0.5,y:0.8};
  return points;
}

it("timestamps reps in media time and clears stale skeletons on seeks", () => {
  const { add, report } = reportBuilder("bodyweight-squat");
  for(let t=0;t<=1600;t+=100) add(squat(t>=400 && t<1100),1,t);
  expect(report.result?.detected).toBe(1);
  expect(report.markers[0]).toMatchObject({rep:1,ms:200});
  expect(sampleAt(report.samples,450)?.ms).toBe(400);
  expect(sampleAt(report.samples,1850)).toBeUndefined();
  expect(sampleAt(report.samples,-1)).toBeUndefined();
  expect(report.result).not.toHaveProperty("samples");
});

it("does not bridge a missing portion of a recorded rep", () => {
  const { add, report } = reportBuilder("bodyweight-squat");
  for(let t=0;t<1000;t+=100) add(squat(t>=300),1,t);
  add([],1,1200);
  add(squat(false),1,2000);
  expect(report.result).toBeUndefined();
});

it("combines measured working reps by session without future, unrelated, warmup or edited sets",()=>{
  const set = (n:number, range:number) => ({completed:true,reps:n,vision:{detected:n,range,outMs:600,backMs:400}});
  const sessions = [1,2,3].map(startedAt=>({id:String(startedAt),startedAt,status:"completed",exercises:[
    {exerciseId:"push-up",sets:[set(3,80),{...set(1,10),type:"warmup"},{...set(4,10),reps:9}]},
    {exerciseId:"push-up",sets:[set(1,100),{...set(3,10),completed:false}]},
    {exerciseId:"pull-up",sets:[set(9,10)]},
  ]})) as WorkoutSession[];
  const history = visionHistory(sessions,"push-up",2);
  expect(history.map(r=>r.date)).toEqual([2,1]);
  expect(history[0]).toMatchObject({count:4,range:85,ms:1000});
});
