const UserProfile = require("../models/UserProfile");
const callLLM = require("../services/llm.service");
const extractJSON = require("../utils/jsonExtractor");

exports.evaluateAnswers = async (req, res) => {
  try {
    const answers = JSON.stringify(req.body.answers || {});

    const prompt = `
You are an AI evaluator agent.

User answers:
${answers}

Your task:
Extract the user's skill profile, known topics, strong points, and weak points.

Rules (VERY IMPORTANT):
- Return ONLY valid JSON
- No explanation, no markdown
- JSON must start with { and end with }

Required format:
{
  "level": "beginner | intermediate",
  "mathStrength": "low | medium | high",
  "learningStyle": "theory | practical",
  "goalType": "interview | project | college",
  "knownTopics": "Comma-separated topics the user already knows (or 'None specified')",
  "strongPoints": "Comma-separated strong areas the user is confident in (or 'None specified')",
  "weakPoints": "Comma-separated weak areas or gaps to prioritize (or 'Core fundamentals')",
  "backgroundSummary": "A concise 1-sentence summary of what the user already knows and what they need to improve"
}
`;

    let profile;

    try {
      const output = await callLLM(prompt);
      profile = extractJSON(output);
    } catch (err) {
      console.warn("Evaluation LLM failed, using fallback profile:", err.message);
      profile = {
        level: "beginner",
        mathStrength: "medium",
        learningStyle: "practical",
        goalType: "interview",
        knownTopics: "None specified",
        strongPoints: "None specified",
        weakPoints: "Core fundamentals and practical problem solving",
        backgroundSummary: "Starting from fundamentals with a focus on practical mastery."
      };
    }

    const saved = await UserProfile.findOneAndUpdate(
      { goalId: req.params.goalId },
      { goalId: req.params.goalId, ...profile },
      { upsert: true, new: true }
    );

    res.json(saved);
  } catch (error) {
    console.error("Evaluation Agent Error:", error);
    res.status(500).json({
      error: "Evaluation failed safely"
    });
  }
};
