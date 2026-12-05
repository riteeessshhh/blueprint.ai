const Task = require("../models/Task");
const Memory = require("../models/Memory");

exports.toggleSubtask = async (req, res) => {
  try {
    const { taskId, subtaskId } = req.params;

    const task = await Task.findById(taskId);
    if (!task) return res.status(404).json({ error: "Task not found" });

    const subtask = task.subtasks.id(subtaskId);
    if (!subtask) return res.status(404).json({ error: "Subtask not found" });

    subtask.completed = !subtask.completed;

    // Keep parent task status in sync with subtask completion
    const allCompleted =
      task.subtasks.length > 0 && task.subtasks.every((st) => st.completed);
    task.status = allCompleted ? "completed" : "pending";

    await task.save();

    // Sync completedTasks in Memory for adaptive replanning
    const memory = await Memory.findOne({ goalId: task.goalId });
    if (memory) {
      const label = `Day ${task.day}: ${task.title}`;
      if (allCompleted && !memory.completedTasks.includes(label)) {
        memory.completedTasks.push(label);
      } else if (!allCompleted) {
        memory.completedTasks = memory.completedTasks.filter((t) => t !== label);
      }
      await memory.save();
    }

    res.json(task);
  } catch (error) {
    console.error("Failed to toggle subtask", error);
    res.status(500).json({ error: "Failed to toggle subtask" });
  }
};
