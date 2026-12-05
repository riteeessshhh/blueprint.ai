const router = require("express").Router();

const { createGoal, getGoal, updateGoal, deleteGoal, getUserGoals, getSharedRoadmap } = require("../controllers/goal.controller");
const { generateQuestions } = require("../controllers/question.controller");
const { evaluateAnswers } = require("../controllers/evaluation.controller");
const { generatePlan } = require("../controllers/planner.controller");
const { toggleSubtask } = require("../controllers/task.controller");
const { replan } = require("../controllers/observer.controller");
const { protect, protectOptional } = require("../middleware/auth.middleware");

router.post("/goal", protectOptional, createGoal);
router.get("/goals/user", protect, getUserGoals);
router.get("/goal/:goalId", getGoal);
router.put("/goal/:goalId", protectOptional, updateGoal);
router.delete("/goal/:goalId", protect, deleteGoal);
router.get("/roadmap/:goalId", getSharedRoadmap);

router.post("/questions/:goalId", generateQuestions);
router.post("/answers/:goalId", evaluateAnswers);
router.post("/plan/:goalId", generatePlan);
router.post("/replan/:goalId", replan);

router.put("/tasks/:taskId/subtasks/:subtaskId/toggle", protectOptional, toggleSubtask);

module.exports = router;
