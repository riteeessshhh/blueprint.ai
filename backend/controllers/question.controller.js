const AssessmentQuestion = require("../models/AssessmentQuestion");
const Goal = require("../models/Goal");
const callLLM = require("../services/llm.service");
const extractJSON = require("../utils/jsonExtractor");

exports.generateQuestions = async (req, res) => {
  try {
    const goal = await Goal.findById(req.params.goalId);

    if (!goal) {
      return res.status(404).json({ error: "Goal not found" });
    }

    const prompt = `
You are an AI diagnostic assessment agent.

User Goal & Time Constraint:
- Topic: "${goal.title}"
- Final Goal: "${goal.finalGoal || "General Mastery"}"
- Time Available: ${goal.days} days, ${goal.dailyHours} hours/day.

Your task:
Generate 4 short, easy-to-answer questions tailored to "${goal.title}" (${goal.finalGoal || "General Mastery"}) so we know:
1. Their current experience level
2. Which specific topics they ALREADY know / their strong points (so we don't waste time repeating them)
3. Their WEAK points or topics they struggle with (so we focus extra time there)
4. How they prefer to prepare (e.g., coding drills, concepts & output questions, mini-projects)

For each question, also include 3 short, topic-relevant "quickOptions" the user can click in one tap if they don't want to type.

STRICT RULES:
- Return ONLY a valid JSON array starting with [ and ending with ]
- Each item must have: "question" (string), "type" (string), and "quickOptions" (array of 3 short strings)
- Keep questions short, friendly, and specific to "${goal.title}"

FORMAT:
[
  {
    "question": "Which ${goal.title} topics are you already comfortable with (your strong points)?",
    "type": "strong_points",
    "quickOptions": ["Only basics", "Core fundamentals", "Most topics except advanced"]
  }
]
`;

    let questions;
    try {
      const output = await callLLM(prompt);
      questions = extractJSON(output);
      if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error("Invalid question list returned");
      }
    } catch (err) {
      console.warn("Question LLM failed, using fallback questions:", err.message);
      questions = [
        {
          question: `What is your current experience level with ${goal.title}?`,
          type: "level",
          quickOptions: ["Complete beginner", "Know the basics", "Intermediate, need polish"]
        },
        {
          question: `Which ${goal.title} topics do you already know well (strong points)?`,
          type: "strong_points",
          quickOptions: ["None yet", "Basic syntax & fundamentals", "Core concepts, need interview prep"]
        },
        {
          question: `Which ${goal.title} topics are your weak points or confuse you most?`,
          type: "weak_points",
          quickOptions: ["Everything is new", "Problem-solving & edge cases", "Advanced / tricky concepts"]
        },
        {
          question: `How do you want to spend most of your ${goal.dailyHours} hrs/day?`,
          type: "learning_style",
          quickOptions: ["Hands-on coding & problems", "Mix of concepts + practice", "Mock questions & debugging"]
        }
      ];
    }

    await AssessmentQuestion.deleteMany({ goalId: req.params.goalId });

    const saved = await AssessmentQuestion.insertMany(
      questions.slice(0, 4).map((q) => ({
        goalId: req.params.goalId,
        question: q.question,
        type: q.type || "text",
        quickOptions: Array.isArray(q.quickOptions) ? q.quickOptions.slice(0, 3) : []
      }))
    );

    res.json(saved);
  } catch (error) {
    console.error("Question Agent Error:", error);
    res.status(500).json({ error: "Failed to generate assessment questions" });
  }
};
