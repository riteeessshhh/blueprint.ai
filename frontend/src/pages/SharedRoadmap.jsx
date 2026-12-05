import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getSharedRoadmap } from "../api/agent";
import TaskList from "../components/TaskList";
import "./Dashboard.css";

function SharedRoadmap() {
  const { goalId } = useParams();
  const [goal, setGoal] = useState(null);
  const [profile, setProfile] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchShared = async () => {
      try {
        const res = await getSharedRoadmap(goalId);
        setGoal(res.data.goal);
        setProfile(res.data.profile);
        setTasks(res.data.tasks || []);
      } catch (err) {
        console.error("Failed to load shared roadmap", err);
        setError("Roadmap not found or unavailable.");
      } finally {
        setLoading(false);
      }
    };

    fetchShared();
  }, [goalId]);

  const totalSubtasks = tasks.reduce((acc, t) => acc + (t.subtasks?.length || 0), 0);
  const completedSubtasks = tasks.reduce(
    (acc, t) => acc + (t.subtasks?.filter((st) => st.completed).length || 0),
    0
  );
  const progressPct = totalSubtasks > 0 ? Math.round((completedSubtasks / totalSubtasks) * 100) : 0;

  if (loading) {
    return (
      <div className="dashboard-container">
        <div className="dashboard-loading">🔗 Loading shared roadmap...</div>
      </div>
    );
  }

  if (error || !goal) {
    return (
      <div className="dashboard-container" style={{ textAlign: "center", paddingTop: "80px" }}>
        <h2>Roadmap Not Found</h2>
        <p style={{ color: "#9ca3af", marginTop: "12px" }}>{error || "This link may be invalid."}</p>
        <Link to="/" className="customize-toggle-btn" style={{ display: "inline-block", marginTop: "24px", textDecoration: "none" }}>
          🚀 Create Your Own Roadmap
        </Link>
      </div>
    );
  }

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <span style={{ fontSize: "12px", textTransform: "uppercase", letterSpacing: "1.5px", color: "#60a5fa", fontWeight: 600 }}>
          Shared Read-Only Roadmap
        </span>
        <h2 style={{ marginTop: "8px" }}>🎯 {goal.title}</h2>
        {goal.finalGoal && (
          <p className="goal-text" style={{ fontSize: "16px", opacity: 0.85 }}>
            Final Goal: {goal.finalGoal}
          </p>
        )}

        <div style={{ display: "flex", gap: "16px", justifyContent: "center", marginTop: "16px", flexWrap: "wrap", color: "#9ca3af", fontSize: "14px" }}>
          <span>📅 {goal.days} Days</span>
          <span>⏱️ {goal.dailyHours} hrs/day</span>
          {profile?.level && <span>📊 Level: {profile.level}</span>}
          {profile?.learningStyle && <span>🧠 Style: {profile.learningStyle}</span>}
        </div>

        <div style={{ maxWidth: "460px", margin: "20px auto 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#d1d5db", marginBottom: "6px" }}>
            <span>Progress</span>
            <span>{completedSubtasks}/{totalSubtasks} hours ({progressPct}%)</span>
          </div>
          <div style={{ height: "8px", background: "rgba(255,255,255,0.08)", borderRadius: "999px", overflow: "hidden" }}>
            <div style={{ width: `${progressPct}%`, height: "100%", background: "linear-gradient(90deg, #3b82f6, #10b981)", transition: "width 0.3s ease" }} />
          </div>
        </div>

        <div style={{ marginTop: "20px" }}>
          <Link to="/" className="customize-toggle-btn" style={{ display: "inline-block", textDecoration: "none", marginTop: 0 }}>
            ✨ Build Your Own Roadmap
          </Link>
        </div>
      </div>

      <div className="dashboard-content">
        <TaskList tasks={tasks} setTasks={setTasks} readOnly={true} />
      </div>
    </div>
  );
}

export default SharedRoadmap;
