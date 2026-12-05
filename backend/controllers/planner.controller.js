const Task = require("../models/Task");
const UserProfile = require("../models/UserProfile");
const Goal = require("../models/Goal");
const callLLM = require("../services/llm.service");
const extractJSON = require("../utils/jsonExtractor");
const { buildStrategy } = require("./strategy.controller");

/* ---------- helper: normalize plan ---------- */
function normalizePlan(plan, startDay = 1) {
  return plan.map((item, index) => {
    let day = item.day;

    // ensure day is string
    if (typeof day === "number") {
      day = day.toString();
    }

    if (typeof day !== "string" || !day.trim()) {
      day = `${startDay + index}`;
    }

    const rawSubtasks = Array.isArray(item.subtasks) ? item.subtasks : [];
    const subtasks = rawSubtasks.map((st, sIdx) => ({
      hour: st.hour || `Hour ${sIdx + 1}`,
      activity: st.activity || "Complete focused hands-on practice.",
      completed: Boolean(st.completed)
    }));

    return {
      title: item.title || `Day ${day} Milestone`,
      day,
      status: "pending",
      subtasks
    };
  });
}

exports.normalizePlan = normalizePlan;

exports.generatePlan = async (req, res) => {
  try {
    const goalId = req.params.goalId;

    /* 1️⃣ fetch goal + profile */
    const goal = await Goal.findById(goalId);
    const profile = await UserProfile.findOne({ goalId });

    if (!goal || !profile) {
      return res.status(404).json({
        error: "Goal or user profile not found"
      });
    }

    const forceRegenerate = req.query.regenerate === "true";
    if (!forceRegenerate) {
      const existingTasks = await Task.find({ goalId });
      if (existingTasks.length > 0) {
        existingTasks.sort((a, b) => parseInt(a.day, 10) - parseInt(b.day, 10));
        return res.json(existingTasks);
      }
    }

    /* 2️⃣ dynamic + strict prompt */
    const daysCount = Math.max(1, parseInt(goal.days, 10) || 7);
    const hoursPerDay = Math.max(1, parseInt(goal.dailyHours, 10) || 2);
    const totalHours = daysCount * hoursPerDay;
    const strategy = buildStrategy(profile);

    const prompt = `You are a world-class curriculum architect. Your roadmaps are legendary for being so specific that a student can follow them blindfolded and still make progress.

═══════════════════════════════════════
STUDENT PROFILE & TEACHING STRATEGY
═══════════════════════════════════════
• Topic: "${goal.title}"
• Final Goal: "${goal.finalGoal || 'General mastery'}"
• Schedule: ${daysCount} days × ${hoursPerDay} hours/day = ${totalHours} total hours
• Skill Level: ${profile.level}
• Learning Style: ${profile.learningStyle}
• Topics Already Known: "${profile.knownTopics || 'None specified'}"
• Strong Points: "${profile.strongPoints || 'None specified'}"
• Weak Points / Gaps to Prioritize: "${profile.weakPoints || 'Core fundamentals'}"
• Background: "${profile.backgroundSummary || 'Complete beginner, no prior knowledge'}"
• Custom Instructions: "${goal.additionalInstructions || 'None'}"
• Strategy Approach: ${strategy.approach} (if intuitive-first, avoid heavy math formulas and teach via intuition & examples)
• Strategy Depth: ${strategy.depth} (if slow, break concepts into smaller steps; if fast, move quickly past basics)
• Strategy Focus: ${strategy.focus} (if hands-on, prioritize building & coding; if conceptual, include deeper mental models & interview prep)

═══════════════════════════════════════
QUALITY RULES (MANDATORY)
═══════════════════════════════════════

RULE 1 — EVERY HOUR MUST HAVE A CONCRETE DELIVERABLE
Each hour must end with the student having DONE the skill, not just read or documented it. The deliverable is the skill output itself — code that runs, a dish that's cooked, a song that's played, a problem that's solved.
• ❌ BAD: "Learn about arrays and practice using them"
• ❌ BAD: "Complete exercises on a platform like FreeCodeCamp"
• ❌ BAD: "Study X for 30 minutes, then practice for 30 minutes"
• ❌ BAD: "Create a spreadsheet listing tools" or "Make a journal entry" or "Create flashcards" (these are admin, not skill practice)
• ✅ GOOD: "Build a grocery list app in the browser console: create an array, write functions to add/remove items by name, and display the list using console.table(). Test with at least 5 items."
• ✅ GOOD: "Solve 10 'fork' puzzles on lichess.org/training (target: 7/10 correct). After each wrong answer, analyze why you missed it."
• ✅ GOOD: "Cook a classic bruschetta: dice 4 Roma tomatoes, mince 2 garlic cloves, toss with olive oil and fresh basil. Toast 8 baguette slices, rub with garlic, top with the mixture. Taste and adjust salt/acid balance."

RULE 2 — NEVER USE THESE FILLER PATTERNS
These are BANNED phrases. If you use any of them, the response is a failure:
• "Complete a set of exercises on…"
• "Practice [topic] for X hour(s)"
• "Using online platforms like…"
• "Learn about X and practice"
• "Study X, then practice X"
• "Focus on [vague concept]"
• "Reinforce understanding of…"
• "Create a spreadsheet/journal/mind map/graph to…"
• "Take notes on…" (as the primary activity)
• "Share with a partner or family member for feedback"
• "Save it as [filename]" (as the deliverable)
The student's time is precious. Maximize DOING the actual skill. Documentation should never be the main activity of any hour.

RULE 3 — PROGRESSIVE DIFFICULTY WITH CLEAR MILESTONES
• Days 1–${Math.max(1, Math.ceil(daysCount * 0.3))}: Foundation & Weak-Point Repair — core concepts and targeted fixes for weak points
• Days ${Math.min(daysCount, Math.max(1, Math.ceil(daysCount * 0.3) + 1))}–${Math.min(daysCount, Math.max(2, Math.ceil(daysCount * 0.7)))}: Application — real scenarios, problem-solving, increasing independence
• Days ${Math.min(daysCount, Math.max(2, Math.ceil(daysCount * 0.7) + 1))}–${daysCount}: Mastery — capstone, mock challenges, or timed drills tied directly to "${goal.finalGoal || goal.title}"
Each day's title should reflect a SPECIFIC milestone achieved that day, not a generic topic name.

RULE 4 — RESPECT STRONG POINTS & TARGET WEAK POINTS
Do NOT waste full hours teaching topics listed under "Topics Already Known" or "Strong Points" — at most a 10-minute warm-up or combine them into harder scenarios. Dedicate the bulk of the hours to fixing "Weak Points" and preparing specifically for "${goal.finalGoal || goal.title}".

RULE 5 — NO HALLUCINATIONS
Only recommend tools, platforms, resources, and techniques that actually exist and are directly relevant to "${goal.title}". Never suggest tools from a different domain.

RULE 6 — EACH HOUR IS DIFFERENT
No two hours across the entire roadmap should feel similar. Vary the format: build something, watch+implement, solve targeted problems, teach-back exercise, timed challenge, analyze examples, create from memory, etc.

RULE 7 — START DOING FROM HOUR 1
The student should be DOING the skill by the very first hour. No spending entire days on setup, planning, or theory before touching the actual skill. Weave theory INTO practice, never before it.

RULE 8 — BE SPECIFIC ABOUT WHAT TO CREATE OR SOLVE
Name the exact problems, mini-builds, output questions, or drills to complete in each hour.

═══════════════════════════════════════
OUTPUT FORMAT (STRICT JSON)
═══════════════════════════════════════
Return ONLY a valid JSON array. No markdown, no explanation, no text before or after.
• Exactly ${daysCount} objects (one per day, numbered "1" to "${daysCount}")
• Exactly ${hoursPerDay} subtasks per day ("Hour 1" to "Hour ${hoursPerDay}")
• Each subtask has "hour" and "activity" (detailed, actionable, 2-4 sentences)

[
  {
    "title": "Specific Milestone Title (not generic)",
    "day": "1",
    "subtasks": [
      {
        "hour": "Hour 1",
        "activity": "Detailed, actionable task with a concrete deliverable. 2-4 sentences describing exactly what to do, what tool to use, and what the output should be."
      }
    ]
  }
]`;

    let plan;
    try {
      const output = await callLLM(prompt);
      plan = extractJSON(output);
    } catch (err) {
      console.error("LLM Parsing Failed. Using dynamic fallback plan.");
      plan = Array.from({ length: daysCount }).map((_, i) => ({
        title: `Day ${i + 1}: Core ${goal.title} Practice`,
        day: `${i + 1}`,
        subtasks: Array.from({ length: hoursPerDay }).map((__, hIdx) => ({
          hour: `Hour ${hIdx + 1}`,
          activity: `Work through ${goal.title} exercises focused on ${profile.weakPoints || "core concepts"} and verify your output with working examples.`
        }))
      }));
    }

    /* 4️⃣ normalize shape */
    if (!Array.isArray(plan) && plan.roadmap) {
      plan = plan.roadmap;
    }

    if (!Array.isArray(plan)) {
      plan = [plan];
    }

    plan = normalizePlan(plan);

    /* 5️⃣ replace old tasks */
    await Task.deleteMany({ goalId });

    const tasks = await Task.insertMany(
      plan.map(t => ({
        goalId,
        title: t.title,
        day: t.day,
        status: t.status,
        subtasks: t.subtasks || []
      }))
    );

    res.json(tasks);

  } catch (error) {
    console.error("Planner Agent Error:", error);
    res.status(500).json({
      error: "Planning failed safely"
    });
  }
};
