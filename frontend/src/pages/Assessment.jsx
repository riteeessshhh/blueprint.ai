import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getAssessmentQuestions,
  submitAssessmentAnswers
} from "../api/agent";
import "./Assessment.css";

function Assessment() {
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const goalId = localStorage.getItem("goalId");
  const navigate = useNavigate();

  useEffect(() => {
    if (!goalId) {
      navigate("/");
      return;
    }

    const fetchQuestions = async () => {
      try {
        const res = await getAssessmentQuestions(goalId);
        setQuestions(res.data);
      } catch (err) {
        console.error("Failed to load assessment questions", err);
        setErrorMsg("Could not load assessment questions. Please go back and try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchQuestions();
  }, [goalId, navigate]);

  const handleChange = (question, value) => {
    setErrorMsg("");
    setAnswers((prev) => ({
      ...prev,
      [question]: value
    }));
  };

  const handleSkip = async () => {
    const skippedAnswers = {};
    questions.forEach((q) => {
      skippedAnswers[q.question] = "Complete beginner — no prior experience";
    });
    setAnswers(skippedAnswers);

    try {
      setSubmitting(true);
      await submitAssessmentAnswers(goalId, skippedAnswers);
      navigate("/dashboard?start=1");
    } catch (err) {
      console.error("Failed to submit answers", err);
      setErrorMsg("Failed to submit assessment. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    const unanswered = questions.some((q) => !answers[q.question]?.trim());
    if (unanswered) {
      setErrorMsg("Please answer each question (or tap a quick option).");
      return;
    }

    try {
      setSubmitting(true);
      await submitAssessmentAnswers(goalId, answers);
      navigate("/dashboard?start=1");
    } catch (err) {
      console.error("Failed to submit answers", err);
      setErrorMsg("Failed to submit assessment. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="assessment-loading">
        🤖 Preparing your quick skill check...
      </div>
    );
  }

  return (
    <div className="assessment-container">
      <div className="assessment-card glass-panel">
        <h2>🧠 Quick Skill Check</h2>
        <p className="subtitle">
          Tap an option or type briefly so we skip what you know and focus on your weak spots
        </p>

        <button className="skip-btn" onClick={handleSkip} disabled={submitting}>
          {submitting ? "🤖 Building Roadmap..." : "⏩ Skip (I'm a complete beginner)"}
        </button>

        {questions.map((q, index) => {
          const currentVal = answers[q.question] || "";
          const options = Array.isArray(q.quickOptions) ? q.quickOptions : [];

          return (
            <div key={q._id || index} className="question-card">
              <span className="question-index">Q{index + 1}</span>

              <p className="question-text">{q.question}</p>

              <input
                type="text"
                placeholder="Type your answer (e.g., Arrays, loops / weak in promises)..."
                value={currentVal}
                onChange={(e) => handleChange(q.question, e.target.value)}
              />

              <div className="dk-chip-container">
                {options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`dk-chip ${currentVal === opt ? "active" : ""}`}
                    onClick={() => handleChange(q.question, opt)}
                  >
                    {opt}
                  </button>
                ))}
                <button
                  type="button"
                  className={`dk-chip ${currentVal === "I don't know" ? "active" : ""}`}
                  onClick={() => handleChange(q.question, "I don't know")}
                >
                  🤷‍♂️ Not sure
                </button>
              </div>
            </div>
          );
        })}

        {errorMsg && (
          <p style={{ color: "#f87171", fontSize: "14px", marginTop: "12px", textAlign: "center" }}>
            {errorMsg}
          </p>
        )}

        <button
          className="submit-btn"
          onClick={handleSubmit}
          disabled={submitting}
        >
          {submitting ? "Analyzing your strengths & gaps..." : "Build My Tailored Roadmap 🚀"}
        </button>
      </div>
    </div>
  );
}

export default Assessment;
