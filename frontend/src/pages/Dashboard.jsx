import { useEffect, useState, useContext } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { jsPDF } from "jspdf";
import TaskList from "../components/TaskList";
import { generatePlan, replan, getGoal, updateGoal } from "../api/agent";
import { AuthContext } from "../context/AuthContext";
import { downloadRoadmapICS } from "../utils/calendarExport";
import "./Dashboard.css";

function Dashboard() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeDay, setActiveDay] = useState("all");

  const [goalData, setGoalData] = useState(null);
  const [customizing, setCustomizing] = useState(false);
  const [showReplan, setShowReplan] = useState(false);
  const [replanning, setReplanning] = useState(false);
  const [remainingDays, setRemainingDays] = useState(3);
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarStartDate, setCalendarStartDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split("T")[0];
  });
  const [calendarStartTime, setCalendarStartTime] = useState("09:00");
  const [copiedShare, setCopiedShare] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [formData, setFormData] = useState({
    title: "", finalGoal: "", days: 7, dailyHours: 3, additionalInstructions: ""
  });

  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const goalId = localStorage.getItem("goalId");

  useEffect(() => {
    const startParam = new URLSearchParams(location.search).get("start");
    if (startParam) {
      setActiveDay(startParam);
    }
  }, [location.search]);

  useEffect(() => {
    if (!goalId) {
      setLoading(false);
      return;
    }

    const fetchGoalAndPlan = async () => {
      setLoading(true);
      try {
        const [goalRes, planRes] = await Promise.all([
          getGoal(goalId),
          generatePlan(goalId)
        ]);
        setGoalData(goalRes.data);
        setFormData({
          title: goalRes.data.title || "",
          finalGoal: goalRes.data.finalGoal || "",
          days: goalRes.data.days || 7,
          dailyHours: goalRes.data.dailyHours || 3,
          additionalInstructions: goalRes.data.additionalInstructions || ""
        });
        const loadedTasks = Array.isArray(planRes.data) ? planRes.data : [];
        setTasks(loadedTasks);

        const startParam = new URLSearchParams(window.location.search).get("start");
        if (startParam && loadedTasks.length > 0) {
          const exists = loadedTasks.some((t) => String(t.day) === String(startParam));
          setActiveDay(exists ? String(startParam) : String(loadedTasks[0].day));
        }
      } catch (err) {
        console.error("Error fetching data", err);
      } finally {
        setLoading(false);
      }
    };

    fetchGoalAndPlan();
  }, [goalId]);

  const handleReplan = async () => {
    try {
      setReplanning(true);
      const res = await replan(goalId, remainingDays);
      if (Array.isArray(res.data)) {
        setTasks(res.data);
        setGoalData(prev => prev ? { ...prev, days: res.data.length } : prev);
        setShowReplan(false);
        setActiveDay("all");
      }
    } catch (err) {
      console.error("Failed to replan schedule", err);
      alert("Failed to re-balance schedule. Please try again.");
    } finally {
      setReplanning(false);
    }
  };

  const handleShareRoadmap = async () => {
    const shareUrl = `${window.location.origin}/roadmap/${goalId}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      window.prompt("Copy your shareable roadmap link:", shareUrl);
    }
  };

  const handleDownloadICS = () => {
    downloadRoadmapICS({
      goalTitle: goalData?.title,
      dailyHours: goalData?.dailyHours,
      tasks,
      startDateStr: calendarStartDate,
      startTimeStr: calendarStartTime
    });
    setShowCalendar(false);
  };

  const handleRegenerate = async () => {
    try {
      setLoading(true);
      setCustomizing(false);
      await updateGoal(goalId, formData);
      const planRes = await generatePlan(goalId, true);
      setTasks(planRes.data);
      setGoalData(prev => ({ ...prev, ...formData }));
      localStorage.setItem("goal", formData.title);
    } catch (err) {
      console.error("Failed to regenerate plan", err);
      alert("Failed to regenerate plan");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveRoadmap = async () => {
    if (!user) {
      navigate("/signup?save=true");
      return;
    }
    try {
      const res = await updateGoal(goalId, { userId: user._id });
      setGoalData(res.data);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      console.error("Failed to save roadmap", err);
      alert("Failed to save roadmap. Please try again.");
    }
  };

  const [generatingPdf, setGeneratingPdf] = useState(false);

  const downloadPDF = () => {
    setGeneratingPdf(true);

    try {
      const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 15;
      const contentWidth = pageWidth - margin * 2;
      let y = margin;

      // Helper: hex color to RGB array
      const hex = (h) => {
        const c = h.replace("#", "");
        return [parseInt(c.substring(0, 2), 16), parseInt(c.substring(2, 4), 16), parseInt(c.substring(4, 6), 16)];
      };

      // Helper: draw a rounded rectangle
      const roundedRect = (x, ry, w, h, r, fillColor) => {
        doc.setFillColor(...hex(fillColor));
        doc.roundedRect(x, ry, w, h, r, r, "F");
      };

      // Helper: check if we need a new page, and if so, add one with background
      const checkPage = (needed) => {
        if (y + needed > pageHeight - margin) {
          doc.addPage();
          // Fill new page background
          doc.setFillColor(...hex("#0f1117"));
          doc.rect(0, 0, pageWidth, pageHeight, "F");
          y = margin;
        }
      };

      // Helper: wrap text and return array of lines
      const wrapText = (text, maxWidth, fontSize) => {
        doc.setFontSize(fontSize);
        return doc.splitTextToSize(text, maxWidth);
      };

      // ===== PAGE BACKGROUND =====
      doc.setFillColor(...hex("#0f1117"));
      doc.rect(0, 0, pageWidth, pageHeight, "F");

      // ===== TITLE =====
      const title = goalData?.title || "Roadmap";
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.setTextColor(...hex("#f9fafb"));
      const titleLines = wrapText(title, contentWidth, 22);
      const titleBlockHeight = titleLines.length * 9;
      checkPage(titleBlockHeight + 16);
      titleLines.forEach((line) => {
        doc.text(line, pageWidth / 2, y, { align: "center" });
        y += 9;
      });

      // Subtitle
      y += 2;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...hex("#6b7280"));
      doc.text(`Generated by Blueprint.AI  •  ${new Date().toLocaleDateString()}`, pageWidth / 2, y, { align: "center" });
      y += 8;

      // Divider line
      doc.setDrawColor(...hex("#1f2937"));
      doc.setLineWidth(0.3);
      doc.line(margin, y, pageWidth - margin, y);
      y += 10;

      // ===== INFO BANNER =====
      const bannerText = "This roadmap is hyper-personalized based on your initial assessment and learning level.";
      const bannerLines = wrapText(bannerText, contentWidth - 16, 9);
      const bannerHeight = bannerLines.length * 5 + 10;
      checkPage(bannerHeight + 4);
      roundedRect(margin, y, contentWidth, bannerHeight, 3, "#1e3a8a");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...hex("#93c5fd"));
      let bannerY = y + 7;
      bannerLines.forEach((line) => {
        doc.text(line, margin + 8, bannerY);
        bannerY += 5;
      });
      y += bannerHeight + 8;

      // ===== TASK CARDS =====
      for (const task of tasks) {
        // Pre-calculate card height to know if we need a page break
        const subtasks = task.subtasks || [];
        // Estimate: day label (6) + title lines + gap + subtask blocks
        const titleTextLines = wrapText(task.title || "", contentWidth - 20, 14);
        let estimatedCardHeight = 12 + titleTextLines.length * 7 + 4;
        const subtaskHeights = [];
        for (const st of subtasks) {
          const actLines = wrapText(st.activity || "", contentWidth - 40, 9);
          const stH = Math.max(actLines.length * 4.5 + 10, 16);
          subtaskHeights.push({ lines: actLines, height: stH, hour: st.hour || "" });
          estimatedCardHeight += stH + 3;
        }
        estimatedCardHeight += 8; // padding

        // If card doesn't fit, start a new page
        checkPage(estimatedCardHeight);

        const cardY = y;

        // Card background
        roundedRect(margin, cardY, contentWidth, estimatedCardHeight, 4, "#1f2937");

        // Card border
        doc.setDrawColor(...hex("#374151"));
        doc.setLineWidth(0.3);
        doc.roundedRect(margin, cardY, contentWidth, estimatedCardHeight, 4, 4, "S");

        y = cardY + 8;

        // Day label
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(...hex("#60a5fa"));
        doc.text(`DAY ${task.day}`, margin + 10, y);
        y += 6;

        // Task title
        doc.setFont("helvetica", "bold");
        doc.setFontSize(14);
        doc.setTextColor(...hex("#f9fafb"));
        titleTextLines.forEach((line) => {
          doc.text(line, margin + 10, y);
          y += 7;
        });
        y += 2;

        // Subtasks
        for (let si = 0; si < subtaskHeights.length; si++) {
          const { lines, height, hour } = subtaskHeights[si];
          const stX = margin + 6;
          const stW = contentWidth - 12;

          // Subtask background
          roundedRect(stX, y, stW, height, 3, "#111827");

          // Left blue accent bar
          doc.setFillColor(...hex("#3b82f6"));
          doc.rect(stX, y + 1.5, 1, height - 3, "F");

          // Hour badge
          const badgeW = 16;
          const badgeH = 5.5;
          const badgeX = stX + 5;
          const badgeY = y + 3;
          roundedRect(badgeX, badgeY, badgeW, badgeH, 1.5, "#1e3a5f");
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7);
          doc.setTextColor(...hex("#93c5fd"));
          doc.text(hour, badgeX + badgeW / 2, badgeY + 3.8, { align: "center" });

          // Activity text
          doc.setFont("helvetica", "normal");
          doc.setFontSize(9);
          doc.setTextColor(...hex("#d1d5db"));
          let actY = y + 6;
          const textX = badgeX + badgeW + 4;
          const textMaxW = stW - (badgeW + 18);
          const rewrappedLines = wrapText(lines.join(" "), textMaxW, 9);
          rewrappedLines.forEach((line) => {
            doc.text(line, textX, actY);
            actY += 4.5;
          });

          y += height + 3;
        }

        y += 6;
      }

      // ===== FOOTER on last page =====
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7);
      doc.setTextColor(...hex("#4b5563"));
      doc.text("Blueprint.AI — Your personalized learning roadmap", pageWidth / 2, pageHeight - 8, { align: "center" });

      // Save
      const filename = `Blueprint_${goalData?.title?.replace(/\s+/g, "_") || "Roadmap"}.pdf`;
      doc.save(filename);
    } catch (err) {
      console.error("PDF generation failed:", err);
      alert("PDF generation failed. Please try again.");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const isSaved = !!goalData?.userId;
  const totalSubtasks = tasks.reduce((acc, t) => acc + (t.subtasks?.length || 0), 0);
  const completedSubtasks = tasks.reduce(
    (acc, t) => acc + (t.subtasks?.filter((st) => st.completed).length || 0),
    0
  );
  const progressPct = totalSubtasks > 0 ? Math.round((completedSubtasks / totalSubtasks) * 100) : 0;

  const visibleTasks =
    activeDay === "all"
      ? tasks
      : tasks.filter((t) => String(t.day) === String(activeDay));

  const activeDayIndex = tasks.findIndex((t) => String(t.day) === String(activeDay));

  if (!loading && !goalId) {
    return (
      <div className="dashboard-container" style={{ textAlign: "center", paddingTop: "80px" }}>
        <h2>No Active Roadmap Selected</h2>
        <p style={{ color: "#9ca3af", marginTop: "12px" }}>
          Create a new roadmap or open one from your profile.
        </p>
        <div style={{ display: "flex", gap: "12px", justifyContent: "center", marginTop: "24px" }}>
          <Link to="/" className="customize-toggle-btn" style={{ textDecoration: "none", marginTop: 0 }}>
            🚀 Create Roadmap
          </Link>
          {user && (
            <Link to="/profile" className="customize-toggle-btn" style={{ textDecoration: "none", marginTop: 0 }}>
              📂 My Roadmaps
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h2>🎯 Your Roadmap</h2>
        <p className="goal-text">{goalData?.title || "Loading..."}</p>
        {goalData?.finalGoal && !loading && (
          <p style={{ color: "#9ca3af", marginTop: "8px", fontSize: "15px" }}>
            Goal: {goalData.finalGoal} • {goalData.days} Days × {goalData.dailyHours} hrs/day
          </p>
        )}

        {!loading && totalSubtasks > 0 && (
          <div className="dash-progress-wrap">
            <div className="dash-progress-labels">
              <span>Completed Progress</span>
              <span>{completedSubtasks}/{totalSubtasks} hours ({progressPct}%)</span>
            </div>
            <div className="dash-progress-bar">
              <div className="dash-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        )}
        
        {!loading && (
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '20px', flexWrap: 'wrap' }}>
            <button 
              className="customize-toggle-btn"
              onClick={() => { setCustomizing(!customizing); setShowReplan(false); setShowCalendar(false); }}
              style={{ marginTop: 0 }}
              disabled={generatingPdf || replanning}
            >
              {customizing ? "Close Editor" : "✏️ Modify Roadmap"}
            </button>
            <button 
              className="customize-toggle-btn"
              onClick={() => {
                const pendingCount = tasks.filter(
                  t => t.status !== "completed" && !(t.subtasks?.length > 0 && t.subtasks.every(st => st.completed))
                ).length;
                setRemainingDays(Math.max(1, pendingCount));
                setShowReplan(!showReplan);
                setCustomizing(false);
                setShowCalendar(false);
              }}
              style={{ marginTop: 0, background: 'rgba(245, 158, 11, 0.15)', borderColor: '#f59e0b', color: '#fff' }}
              disabled={generatingPdf || replanning}
            >
              {showReplan ? "Close Re-balance" : "🔄 Re-balance Days"}
            </button>
            <button 
              className="customize-toggle-btn"
              onClick={() => { setShowCalendar(!showCalendar); setCustomizing(false); setShowReplan(false); }}
              style={{ marginTop: 0, background: 'rgba(59, 130, 246, 0.15)', borderColor: '#3b82f6', color: '#fff' }}
              disabled={generatingPdf || replanning}
            >
              📅 Add to Calendar
            </button>
            <button 
              className="customize-toggle-btn"
              onClick={handleShareRoadmap}
              style={{ marginTop: 0, background: 'rgba(14, 165, 233, 0.15)', borderColor: '#0ea5e9', color: '#fff' }}
              disabled={generatingPdf || replanning}
            >
              {copiedShare ? "✅ Link Copied!" : "🔗 Share Link"}
            </button>
            <button 
              className="customize-toggle-btn"
              onClick={downloadPDF}
              style={{ marginTop: 0, background: 'rgba(192, 132, 252, 0.15)', borderColor: '#c084fc', color: '#fff' }}
              disabled={generatingPdf || replanning}
            >
              {generatingPdf ? "Generating..." : "📥 Export PDF"}
            </button>
            {!isSaved ? (
              <button 
                className="customize-toggle-btn"
                onClick={handleSaveRoadmap}
                style={{ marginTop: 0, background: 'rgba(16, 185, 129, 0.15)', borderColor: '#10b981', color: '#fff' }}
                disabled={generatingPdf || replanning}
              >
                💾 Save to Profile
              </button>
            ) : savedNotice ? (
              <span className="customize-toggle-btn" style={{ marginTop: 0, background: 'rgba(16, 185, 129, 0.2)', borderColor: '#10b981', cursor: 'default' }}>
                ✅ Saved to Profile
              </span>
            ) : null}
          </div>
        )}
      </div>

      {showReplan && !loading && (
        <div className="customize-panel glass-panel">
          <div style={{ marginBottom: '16px', color: '#d1d5db', fontSize: '14px', lineHeight: 1.5 }}>
            Fell behind or want to finish faster? Blueprint.ai keeps your completed days and re-balances only your remaining tasks.
          </div>
          <div className="customize-grid">
            <div className="cust-input-group">
              <label>Days Available for Remaining Tasks</label>
              <input
                type="number"
                min="1"
                max="60"
                value={remainingDays}
                onChange={e => setRemainingDays(Math.max(1, parseInt(e.target.value, 10) || 1))}
              />
            </div>
          </div>
          <button className="regenerate-btn" onClick={handleReplan} disabled={replanning}>
            {replanning ? "🤖 Re-balancing remaining days..." : "🔄 Re-balance Remaining Days"}
          </button>
        </div>
      )}

      {showCalendar && !loading && (
        <div className="customize-panel glass-panel">
          <div style={{ marginBottom: '16px', color: '#d1d5db', fontSize: '14px', lineHeight: 1.5 }}>
            Export your day-by-day study blocks as an <code>.ics</code> file for Google Calendar, Apple Calendar, or Outlook.
          </div>
          <div className="customize-grid">
            <div className="cust-input-group">
              <label>Start Date</label>
              <input
                type="date"
                value={calendarStartDate}
                onChange={e => setCalendarStartDate(e.target.value)}
              />
            </div>
            <div className="cust-input-group">
              <label>Daily Study Start Time</label>
              <input
                type="time"
                value={calendarStartTime}
                onChange={e => setCalendarStartTime(e.target.value)}
              />
            </div>
          </div>
          <button className="regenerate-btn" onClick={handleDownloadICS}>
            📅 Download Calendar (.ics)
          </button>
        </div>
      )}

      {customizing && !loading && (
        <div className="customize-panel glass-panel">
          <div className="cust-input-group full-width">
            <label>What changes do you want in this roadmap?</label>
            <textarea 
              placeholder="e.g., Skip basic syntax, focus heavily on async/await, closures, and SDE interview coding questions."
              value={formData.additionalInstructions} 
              onChange={e => setFormData({...formData, additionalInstructions: e.target.value})} 
            />
          </div>

          <div className="customize-grid">
            <div className="cust-input-group">
              <label>Topic / Subject</label>
              <input value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} />
            </div>
            <div className="cust-input-group">
              <label>Final Goal</label>
              <input value={formData.finalGoal} onChange={e => setFormData({...formData, finalGoal: e.target.value})} />
            </div>
            <div className="cust-input-group">
              <label>Days</label>
              <input type="number" min="1" max="90" value={formData.days} onChange={e => setFormData({...formData, days: e.target.value})} />
            </div>
            <div className="cust-input-group">
              <label>Hours/Day</label>
              <input type="number" min="1" max="16" value={formData.dailyHours} onChange={e => setFormData({...formData, dailyHours: e.target.value})} />
            </div>
          </div>

          <button className="regenerate-btn" onClick={handleRegenerate}>
            ✨ Apply Changes & Update Roadmap
          </button>
        </div>
      )}

      {loading ? (
        <div className="dashboard-loading">
          🤖 Building your tailored hour-by-hour roadmap...
        </div>
      ) : (
        <div className="dashboard-content" id="roadmap-container">
          {tasks.length > 1 && (
            <div className="day-switcher-bar">
              <button
                type="button"
                className={`day-pill ${activeDay === "all" ? "active" : ""}`}
                onClick={() => setActiveDay("all")}
              >
                All Days ({tasks.length})
              </button>
              {tasks.map((t) => {
                const doneDay = t.subtasks?.length > 0 && t.subtasks.every((st) => st.completed);
                return (
                  <button
                    key={t._id}
                    type="button"
                    className={`day-pill ${String(activeDay) === String(t.day) ? "active" : ""}`}
                    onClick={() => setActiveDay(String(t.day))}
                  >
                    Day {t.day} {doneDay ? "✓" : ""}
                  </button>
                );
              })}
            </div>
          )}

          <TaskList
            tasks={visibleTasks}
            setTasks={setTasks}
          />

          {activeDay !== "all" && tasks.length > 1 && (
            <div className="day-nav-footer">
              <button
                type="button"
                className="customize-toggle-btn"
                style={{ marginTop: 0 }}
                disabled={activeDayIndex <= 0}
                onClick={() => setActiveDay(String(tasks[activeDayIndex - 1].day))}
              >
                ← Previous Day
              </button>
              <button
                type="button"
                className="customize-toggle-btn"
                style={{ marginTop: 0 }}
                disabled={activeDayIndex === -1 || activeDayIndex >= tasks.length - 1}
                onClick={() => setActiveDay(String(tasks[activeDayIndex + 1].day))}
              >
                Next Day →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default Dashboard;
