import {it,expect} from "vitest";
import {normalizeGoals,parseGoal} from "./exercise-goals";

it("stores base units for goal metrics and rejects invalid numbers",()=>{
  expect(parseGoal("220.46","Estimated 1RM","lbs")).toBeCloseTo(100,1);
  expect(parseGoal("1,5","Distance","kg")).toBe(1500);
  expect(parseGoal("1","Distance","lbs")).toBe(1609);
  expect(parseGoal("60","Duration","kg")).toBe(60);
  for(const text of ["", "-2","1.5","Infinity","0","1e3"]) expect(parseGoal(text,"Reps","kg")).toBeNull();
});

it("isolates targets per machine location, load and metric",()=>{
  const valid = {'["row@a","Estimated 1RM",null]':85,'["row@b","Estimated 1RM",null]':65,
    '["pull-up","Reps",-10]':8,'["pull-up","Reps",0]':5};
  expect(normalizeGoals({...valid,wrong:5,'["x","Reps",0]':2.5,'["x","Duration",null]':-1})).toEqual(valid);
  expect(normalizeGoals(null)).toEqual({});
});
