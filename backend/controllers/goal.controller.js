const Goal = require("../models/Goal");
const Memory = require("../models/Memory");
const Task = require("../models/Task");
const UserProfile = require("../models/UserProfile");
const AssessmentQuestion = require("../models/AssessmentQuestion");

exports.createGoal = async (req, res) => {
  try {
    const title = req.body.title?.trim();
    const finalGoal = req.body.finalGoal?.trim() || "";
    const days = Math.min(90, Math.max(1, parseInt(req.body.days, 10) || 1));
    const dailyHours = Math.min(16, Math.max(1, parseInt(req.body.dailyHours, 10) || 1));

    if (!title) {
      return res.status(400).json({ error: "Topic title is required" });
    }

    const payload = { title, days, dailyHours, finalGoal };
    if (req.user) payload.userId = req.user;

    const goal = await Goal.create(payload);
    await Memory.create({ goalId: goal._id, completedTasks: [], skippedTasks: [] });

    res.status(201).json(goal);
  } catch (error) {
    console.error("Create Goal Error:", error);
    res.status(500).json({ error: "Failed to create goal" });
  }
};

exports.getUserGoals = async (req, res) => {
  try {
    const goals = await Goal.find({ userId: req.user }).sort({ _id: -1 }).lean();
    const goalIds = goals.map((g) => g._id);
    const allTasks = await Task.find({ goalId: { $in: goalIds } }).lean();

    const tasksByGoal = new Map();
    for (const task of allTasks) {
      const key = task.goalId.toString();
      if (!tasksByGoal.has(key)) tasksByGoal.set(key, []);
      tasksByGoal.get(key).push(task);
    }

    const enriched = goals.map((goal) => {
      const tasks = (tasksByGoal.get(goal._id.toString()) || []).sort(
        (a, b) => parseInt(a.day, 10) - parseInt(b.day, 10)
      );
      const totalSubtasks = tasks.reduce((sum, t) => sum + (t.subtasks?.length || 0), 0);
      const completedSubtasks = tasks.reduce(
        (sum, t) => sum + (t.subtasks?.filter((st) => st.completed).length || 0),
        0
      );

      return {
        ...goal,
        tasks,
        totalSubtasks,
        completedSubtasks
      };
    });

    res.json(enriched);
  } catch (error) {
    console.error("Get User Goals Error:", error);
    res.status(500).json({ error: "Failed to fetch user goals" });
  }
};

exports.getGoal = async (req, res) => {
  try {
    const goal = await Goal.findById(req.params.goalId);
    if (!goal) return res.status(404).json({ error: "Goal not found" });
    res.json(goal);
  } catch (error) {
    if (error.name === "CastError") {
      return res.status(404).json({ error: "Goal not found" });
    }
    res.status(500).json({ error: "Failed to fetch goal" });
  }
};

exports.updateGoal = async (req, res) => {
  try {
    const { title, days, dailyHours, finalGoal, additionalInstructions, userId } = req.body;
    const updates = {};

    if (title !== undefined) updates.title = title.trim();
    if (days !== undefined) updates.days = Math.min(90, Math.max(1, parseInt(days, 10) || 1));
    if (dailyHours !== undefined) updates.dailyHours = Math.min(16, Math.max(1, parseInt(dailyHours, 10) || 1));
    if (finalGoal !== undefined) updates.finalGoal = finalGoal.trim();
    if (additionalInstructions !== undefined) updates.additionalInstructions = additionalInstructions;
    if (userId || req.user) updates.userId = userId || req.user;

    const goal = await Goal.findByIdAndUpdate(
      req.params.goalId,
      { $set: updates },
      { new: true }
    );

    if (!goal) return res.status(404).json({ error: "Goal not found" });
    res.json(goal);
  } catch (error) {
    if (error.name === "CastError") {
      return res.status(404).json({ error: "Goal not found" });
    }
    res.status(500).json({ error: "Failed to update goal" });
  }
};

exports.deleteGoal = async (req, res) => {
  try {
    const goal = await Goal.findOne({ _id: req.params.goalId, userId: req.user });
    if (!goal) return res.status(404).json({ error: "Roadmap not found" });

    await Promise.all([
      Goal.deleteOne({ _id: goal._id }),
      Task.deleteMany({ goalId: goal._id }),
      UserProfile.deleteMany({ goalId: goal._id }),
      Memory.deleteMany({ goalId: goal._id }),
      AssessmentQuestion.deleteMany({ goalId: goal._id })
    ]);

    res.json({ deleted: true });
  } catch (error) {
    console.error("Delete Goal Error:", error);
    res.status(500).json({ error: "Failed to delete roadmap" });
  }
};

exports.getSharedRoadmap = async (req, res) => {
  try {
    const { goalId } = req.params;
    const goal = await Goal.findById(goalId).select("title days dailyHours finalGoal status");
    if (!goal) return res.status(404).json({ error: "Roadmap not found" });

    const [profile, tasks] = await Promise.all([
      UserProfile.findOne({ goalId }).select("level learningStyle goalType strongPoints weakPoints"),
      Task.find({ goalId })
    ]);

    tasks.sort((a, b) => parseInt(a.day, 10) - parseInt(b.day, 10));

    res.json({ goal, profile, tasks });
  } catch (error) {
    if (error.name === "CastError") {
      return res.status(404).json({ error: "Roadmap not found" });
    }
    res.status(500).json({ error: "Failed to load shared roadmap" });
  }
};
