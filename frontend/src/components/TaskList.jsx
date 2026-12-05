import { toggleSubtask } from "../api/agent";
import TaskCard from "./TaskCard";

function TaskList({ tasks, setTasks, readOnly = false }) {
  const handleToggle = async (taskId, subtaskId) => {
    try {
      const res = await toggleSubtask(taskId, subtaskId);
      setTasks((prev) =>
        prev.map((t) => (t._id === taskId ? res.data : t))
      );
    } catch (err) {
      console.error("Failed to toggle subtask", err);
    }
  };

  return (
    <div>
      {tasks.map((task) => (
        <TaskCard
          key={task._id}
          task={task}
          onToggle={handleToggle}
          readOnly={readOnly}
        />
      ))}
    </div>
  );
}

export default TaskList;
