const callLLM = require("../services/llm.service");
const Task = require("../models/Task");
const Memory = require("../models/Memory");
const Goal = require("../models/Goal");
const UserProfile = require("../models/UserProfile");
const extractJSON = require("../utils/jsonExtractor");
const { buildStrategy } = require("./strategy.controller");
const { normalizePlan } = require("./planner.controller");

exports.replan = async (req, res) => {
  try {
    const { goalId } = req.params;
    const goal = await Goal.findById(goalId);
    if (!goal) {
      return res.status(404).json({ error: "Goal not found" });
    }

    const [profile, memory, allTasks] = await Promise.all([
      UserProfile.findOne({ goalId }),
      Memory.findOne({ goalId }),
      Task.find({ goalId })
    ]);

    allTasks.sort((a, b) => parseInt(a.day, 10) - parseInt(b.day, 10));

    const completedTasks = allTasks.filter(
      (t) =>
        t.status === "completed" ||
        (t.subtasks.length > 0 && t.subtasks.every((st) => st.completed))
    );
    const pendingTasks = allTasks.filter(
      (t) => !completedTasks.some((ct) => ct._id.equals(t._id))
    );

    if (pendingTasks.length === 0) {
      return res.json(allTasks);
    }

    const requestedDays = parseInt(req.body?.remainingDays, 10);
    const remainingDays =
      Number.isFinite(requestedDays) && requestedDays > 0
        ? requestedDays
        : pendingTasks.length;

    const startDay = completedTasks.length + 1;
    const strategy = profile
      ? buildStrategy(profile)
      : { approach: "balanced", depth: "moderate", focus: "hands-on" };

    const completedSummary =
      completedTasks.map((t) => `Day ${t.day}: ${t.title}`).join("\n") || "None yet";
    const pendingSummary = pendingTasks
      .map(
        (t) =>
          `Day ${t.day}: ${t.title} (${t.subtasks
            .filter((st) => !st.completed)
            .map((st) => st.activity)
            .join("; ")})`
      )
      .join("\n");
    const skippedNote =
      memory && memory.skippedTasks.length > 0
        ? `Explicitly skipped topics: ${memory.skippedTasks.join(", ")}`
        : "";

    const prompt = `You are an adaptive curriculum architect. The student fell behind or adjusted their timeline and needs their REMAINING schedule re-balanced.

STUDENT & GOAL:
• Topic: "${goal.title}"
• Final Goal: "${goal.finalGoal || "General mastery"}"
• Daily Hours: ${goal.dailyHours} hours/day
• Remaining Days Available: ${remainingDays} days (starting at Day ${startDay})
• Strong Points: "${profile?.strongPoints || "None specified"}"
• Weak Points: "${profile?.weakPoints || "Core fundamentals"}"
• Teaching Strategy: approach=${strategy.approach}, depth=${strategy.depth}, focus=${strategy.focus}

ALREADY COMPLETED (do NOT repeat these):
${completedSummary}

PENDING / MISSED TASKS TO RE-BALANCE:
${pendingSummary}
${skippedNote}

RULES:
• Compress, prioritize, and re-sequence ONLY the remaining topics into exactly ${remainingDays} days.
• Number "day" sequentially starting from "${startDay}" up to "${startDay + remainingDays - 1}".
• Exactly ${goal.dailyHours} subtasks per day ("Hour 1", "Hour 2", etc.), each with a concrete deliverable.
• Return ONLY a valid JSON array. No markdown, no explanation.

[
  {
    "title": "Specific Milestone Title",
    "day": "${startDay}",
    "subtasks": [
      {
        "hour": "Hour 1",
        "activity": "Concrete, actionable task with a deliverable."
      }
    ]
  }
]`;

    let newPlan;
    try {
      const output = await callLLM(prompt);
      newPlan = extractJSON(output);
    } catch (err) {
      console.warn("Replan LLM failed, using safe fallback:", err.message);
      newPlan = pendingTasks.slice(0, remainingDays).map((t, idx) => ({
        title: t.title,
        day: `${startDay + idx}`,
        subtasks: t.subtasks.map((st) => ({
          hour: st.hour,
          activity: st.activity
        }))
      }));
    }

    if (!Array.isArray(newPlan) && newPlan.roadmap) {
      newPlan = newPlan.roadmap;
    }
    if (!Array.isArray(newPlan)) {
      newPlan = [newPlan];
    }

    const normalized = normalizePlan(newPlan, startDay);

    // Preserve completed tasks, replace only pending ones
    const completedIds = completedTasks.map((t) => t._id);
    await Task.deleteMany({ goalId, _id: { $nin: completedIds } });

    const inserted = await Task.insertMany(
      normalized.map((t) => ({
        goalId,
        title: t.title,
        day: t.day,
        status: "pending",
        subtasks: t.subtasks
      }))
    );

    // Update goal total days to match the new timeline
    goal.days = completedTasks.length + inserted.length;
    await goal.save();

    const updatedTasks = [...completedTasks, ...inserted].sort(
      (a, b) => parseInt(a.day, 10) - parseInt(b.day, 10)
    );

    res.json(updatedTasks);
  } catch (error) {
    console.error("Adaptive Replan Error:", error);
    res.status(500).json({ error: "Failed to replan schedule" });
  }
};
