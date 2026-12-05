/**
 * Formats a Date object as an RFC 5545 local timestamp (YYYYMMDDTHHMMSS).
 */
function formatICSDate(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}` +
    `${pad(date.getMonth() + 1)}` +
    `${pad(date.getDate())}T` +
    `${pad(date.getHours())}` +
    `${pad(date.getMinutes())}00`
  );
}

/**
 * Escapes special characters in ICS text fields per RFC 5545.
 */
function escapeICSText(text = "") {
  return String(text)
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Generates and downloads an .ics calendar file with one event per roadmap day.
 */
export function downloadRoadmapICS({ goalTitle, dailyHours = 2, tasks = [], startDateStr, startTimeStr = "09:00" }) {
  const [year, month, day] = startDateStr.split("-").map(Number);
  const [hours, minutes] = startTimeStr.split(":").map(Number);
  const durationHours = Math.max(1, Number(dailyHours) || 1);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Blueprint.ai//Learning Roadmap//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH"
  ];

  tasks.forEach((task, idx) => {
    const start = new Date(year, month - 1, day + idx, hours, minutes, 0);
    const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);

    const subtaskDetails = (task.subtasks || [])
      .map((st) => `${st.hour}: ${st.activity}`)
      .join("\n\n");

    const summary = `Blueprint: Day ${task.day} - ${task.title}`;
    const description = `Goal: ${goalTitle || "Learning Roadmap"}\n\n${subtaskDetails}`;

    lines.push(
      "BEGIN:VEVENT",
      `UID:blueprint-${task._id || idx}-${start.getTime()}@blueprint.ai`,
      `DTSTAMP:${formatICSDate(new Date())}`,
      `DTSTART:${formatICSDate(start)}`,
      `DTEND:${formatICSDate(end)}`,
      `SUMMARY:${escapeICSText(summary)}`,
      `DESCRIPTION:${escapeICSText(description)}`,
      "END:VEVENT"
    );
  });

  lines.push("END:VCALENDAR");

  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const safeName = (goalTitle || "Roadmap").replace(/[^a-z0-9]+/gi, "_");
  link.href = url;
  link.download = `Blueprint_${safeName}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
