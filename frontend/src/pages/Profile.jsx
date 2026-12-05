import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getUserGoals, toggleSubtask, deleteGoal } from "../api/agent";
import "./Profile.css";

function Profile() {
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedGoalId, setExpandedGoalId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const userInfo = localStorage.getItem("userInfo");
    if (!userInfo) {
      navigate("/login");
      return;
    }

    const fetchGoals = async () => {
      try {
        const { data } = await getUserGoals();
        setGoals(data);
      } catch (err) {
        console.error("Failed to fetch goals", err);
      } finally {
        setLoading(false);
      }
    };
    fetchGoals();
  }, [navigate]);

  const handleToggleHour = async (goalId, taskId, subtaskId) => {
    try {
      const { data: updatedTask } = await toggleSubtask(taskId, subtaskId);
      setGoals((prev) =>
        prev.map((goal) => {
          if (goal._id !== goalId) return goal;
          const updatedTasks = (goal.tasks || []).map((t) =>
            t._id === taskId ? updatedTask : t
          );
          const totalSubtasks = updatedTasks.reduce(
            (sum, t) => sum + (t.subtasks?.length || 0),
            0
          );
          const completedSubtasks = updatedTasks.reduce(
            (sum, t) => sum + (t.subtasks?.filter((st) => st.completed).length || 0),
            0
          );
          return {
            ...goal,
            tasks: updatedTasks,
            totalSubtasks,
            completedSubtasks
          };
        })
      );
    } catch (err) {
      console.error("Failed to toggle hour", err);
    }
  };

  const handleStartRoadmap = (goal) => {
    localStorage.setItem("goalId", goal._id);
    localStorage.setItem("goal", goal.title);
    navigate("/dashboard?start=1");
  };

  const handleShare = async (goalId) => {
    const url = `${window.location.origin}/roadmap/${goalId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(goalId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      window.prompt("Copy your shareable roadmap link:", url);
    }
  };

  const handleDelete = async (goalId) => {
    if (!window.confirm("Delete this saved roadmap?")) return;
    try {
      await deleteGoal(goalId);
      setGoals((prev) => prev.filter((g) => g._id !== goalId));
      if (localStorage.getItem("goalId") === goalId) {
        localStorage.removeItem("goalId");
      }
    } catch (err) {
      console.error("Failed to delete goal", err);
    }
  };

  return (
    <div className="profile-container">
      <div className="profile-header">
        <h2>📂 My Roadmaps</h2>
        <p>Tick off your completed hours or launch any roadmap from Day 1.</p>
      </div>

      {loading ? (
        <div className="profile-loading">Loading your roadmaps...</div>
      ) : (
        <div className="goals-grid">
          {goals.length === 0 ? (
            <div className="no-goals glass-panel">
              <p>You haven't saved any roadmaps yet.</p>
              <Link to="/" className="create-link">Create one now ➔</Link>
            </div>
          ) : (
            goals.map((goal) => {
              const total = goal.totalSubtasks || 0;
              const done = goal.completedSubtasks || 0;
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              const isExpanded = expandedGoalId === goal._id;

              return (
                <div key={goal._id} className="goal-card-mini glass-panel">
                  <div>
                    <h3>{goal.title}</h3>
                    {goal.finalGoal && (
                      <p className="goal-sub">{goal.finalGoal}</p>
                    )}
                    <p className="goal-detail">
                      {goal.days} Days • {goal.dailyHours} hrs/day
                    </p>

                    {total > 0 && (
                      <div className="profile-progress-wrap">
                        <div className="profile-progress-label">
                          <span>Progress</span>
                          <span>{done}/{total} hrs ({pct}%)</span>
                        </div>
                        <div className="profile-progress-bar">
                          <div className="profile-progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="profile-checklist">
                      {!goal.tasks || goal.tasks.length === 0 ? (
                        <p className="empty-tasks-note">
                          Click "Start Roadmap" to generate your daily hours.
                        </p>
                      ) : (
                        goal.tasks.map((task) => (
                          <div key={task._id} className="profile-day-block">
                            <div className="profile-day-title">
                              Day {task.day}: {task.title}
                            </div>
                            {(task.subtasks || []).map((st) => (
                              <label key={st._id} className="profile-hour-item">
                                <input
                                  type="checkbox"
                                  checked={Boolean(st.completed)}
                                  onChange={() => handleToggleHour(goal._id, task._id, st._id)}
                                />
                                <span className={st.completed ? "hour-done" : ""}>
                                  <strong>{st.hour}:</strong> {st.activity}
                                </span>
                              </label>
                            ))}
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  <div className="goal-actions">
                    <button
                      className="view-btn primary-start"
                      onClick={() => handleStartRoadmap(goal)}
                    >
                      ▶ Start Roadmap (Day 1)
                    </button>
                    <div className="goal-secondary-actions">
                      <button
                        className="view-btn"
                        onClick={() => setExpandedGoalId(isExpanded ? null : goal._id)}
                      >
                        {isExpanded ? "Hide Hours" : "📋 Tick Hours"}
                      </button>
                      <button
                        className="view-btn icon-btn"
                        onClick={() => handleShare(goal._id)}
                        title="Copy public share link"
                      >
                        {copiedId === goal._id ? "✅" : "🔗"}
                      </button>
                      <button
                        className="view-btn icon-btn danger"
                        onClick={() => handleDelete(goal._id)}
                        title="Delete roadmap"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export default Profile;
