import type { Exercise } from "@/types/workout";

// Catalog corrections are keyed by stable IDs; legacy modes preserve unsnapshotted history.
export const EXERCISE_LOAD_RULES: Record<string, Partial<Exercise>> = {
  "fedb-Kettlebell_Overhead_Triceps_Extension": { loadMode: "total", legacyLoadMode: "per_hand" },
  "fedb-Straight-Arm_Dumbbell_Pullover": { loadMode: "total", legacyLoadMode: "per_hand" },
  "atlas-lying-overhead-dumbbell-triceps-extension": { loadMode: "total", legacyLoadMode: "per_hand" },
  "fedb-Advanced_Kettlebell_Windmill": { loadMode: "unilateral", legacyLoadMode: "per_hand" },
  "fedb-Double_Kettlebell_Windmill": { loadMode: "unilateral", legacyLoadMode: "per_hand" },
  "fedb-Kettlebell_Windmill": { loadMode: "unilateral", legacyLoadMode: "per_hand" },
  "fedb-Kettlebell_Turkish_Get-Up_Lunge_style": { loadMode: "unilateral", legacyLoadMode: "per_hand" },
  "fedb-Kettlebell_Turkish_Get-Up_Squat_style": { loadMode: "unilateral", legacyLoadMode: "per_hand" },
  "fedb-Band_Assisted_Pull-Up": { isBodyweight: true, logType: "reps_only" },
  "fedb-Alternating_Hang_Clean": {
    "logType": "weight_reps"
  },
  "atlas-assisted-chin-up": {
    "isBodyweight": true,
    "defaultAssisted": true,
    "logType": "reps_only"
  },
  "atlas-assisted-dip": {
    "isBodyweight": true,
    "defaultAssisted": true,
    "logType": "reps_only"
  },
  "atlas-assisted-pull-up": {
    "isBodyweight": true,
    "defaultAssisted": true,
    "logType": "reps_only"
  },
  "fedb-Bent_Over_One-Arm_Long_Bar_Row": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-bent-over-one-arm-landmine-row": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Bottoms-Up_Clean_From_The_Hang_Position": {
    "logType": "weight_reps"
  },
  "fedb-Double_Kettlebell_Alternating_Hang_Clean": {
    "logType": "weight_reps"
  },
  "fedb-Extended_Range_One-Arm_Kettlebell_Floor_Press": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "atlas-half-kneeling-single-arm-dumbbell-press": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Hang_Clean": {
    "logType": "weight_reps"
  },
  "fedb-Kettlebell_Hang_Clean": {
    "logType": "weight_reps"
  },
  "fedb-Hang_Clean_-_Below_the_Knees": {
    "logType": "weight_reps"
  },
  "fedb-Smith_Machine_Hang_Power_Clean": {
    "logType": "weight_reps"
  },
  "fedb-Hang_Snatch": {
    "logType": "weight_reps"
  },
  "fedb-Hang_Snatch_-_Below_Knees": {
    "logType": "weight_reps"
  },
  "fedb-Kneeling_Single-Arm_High_Pulley_Row": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Lying_One-Arm_Lateral_Raise": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Dumbbell_Lying_One-Arm_Rear_Lateral_Raise": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Kettlebell_Clean": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Kettlebell_Clean_and_Jerk": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Flat_Bench_Dumbbell_Flye": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Kettlebell_Floor_Press": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_High-Pulley_Cable_Side_Bends": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-One-Arm_Incline_Lateral_Raise": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Kettlebell_Jerk": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Long_Bar_Row": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-One-Arm_Medicine_Ball_Slam": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-One-Arm_Kettlebell_Military_Press_To_The_Side": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Open_Palm_Kettlebell_Clean": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Overhead_Kettlebell_Squats": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Kettlebell_Para_Press": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Kettlebell_Push_Press": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Kettlebell_Row": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Dumbbell_One-Arm_Shoulder_Press": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Side_Deadlift": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-One-Arm_Side_Laterals": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Kettlebell_Snatch": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Kettlebell_Split_Jerk": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-One-Arm_Kettlebell_Split_Snatch": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Dumbbell_One-Arm_Triceps_Extension": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Dumbbell_One-Arm_Upright_Row": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Smith_Machine_One-Arm_Upright_Row": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Kettlebell_One-Legged_Deadlift": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "overhead-triceps-extension-dumbbell": {
    "loadMode": "total",
    "legacyLoadMode": "per_hand"
  },
  "pullover-dumbbell": {
    "loadMode": "total",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Seated_Bent-Over_One-Arm_Dumbbell_Triceps_Extension": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Seated_One-Arm_Dumbbell_Palms-Down_Wrist_Curl": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Seated_One-Arm_Dumbbell_Palms-Up_Wrist_Curl": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "atlas-seated-one-arm-cable-row": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Dumbbell_Seated_One-Leg_Calf_Raise": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "atlas-single-arm-dumbbell-chest-press": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "atlas-single-arm-dumbbell-clean": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Single-Arm_Cable_Crossover": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-single-arm-iso-lateral-machine-row": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-single-arm-kneeling-lat-pulldown": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-single-arm-cable-lateral-raise": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Single-Arm_Linear_Jammer": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-single-arm-overhead-dumbbell-triceps-extension": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Single-Arm_Push-Up": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-single-arm-cable-pushdown": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-one-arm-dumbbell-row": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "atlas-single-leg-box-squat": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-single-leg-dumbbell-calf-raise": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Single-Leg_High_Box_Squat": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-single-leg-hip-thrust": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Single-Leg_Hop_Progression": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Single-Leg_Lateral_Hop": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Single-Leg_Leg_Extension": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-single-leg-leg-press": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-single-leg-romanian-deadlift": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "atlas-single-leg-seated-leg-curl": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Single-Leg_Stride_Jump": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Standing_Bent-Over_One-Arm_Dumbbell_Triceps_Extension": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Standing_Low-Pulley_One-Arm_Triceps_Extension": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Standing_One-Arm_Cable_Curl": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "fedb-Standing_One-Arm_Dumbbell_Curl_Over_Incline_Bench": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Standing_One-Arm_Dumbbell_Triceps_Extension": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Standing_Palm-In_One-Arm_Dumbbell_Press": {
    "loadMode": "unilateral",
    "legacyLoadMode": "per_hand"
  },
  "fedb-Supine_One-Arm_Overhead_Throw": {
    "loadMode": "unilateral",
    "legacyLoadMode": "total"
  },
  "atlas-two-dumbbell-hang-clean": {
    "logType": "weight_reps"
  }
};
