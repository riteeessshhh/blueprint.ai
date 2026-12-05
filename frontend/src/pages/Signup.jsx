import { useState, useContext } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { updateGoal } from "../api/agent";
import "./Auth.css";

function Signup() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const { register } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const isSaveFlow = new URLSearchParams(location.search).get("save") === "true";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    try {
      const user = await register(email, password);

      if (isSaveFlow) {
        const goalId = localStorage.getItem("goalId");
        if (goalId && user && user._id) {
          await updateGoal(goalId, { userId: user._id });
          navigate("/dashboard");
          return;
        }
      }
      navigate("/");
    } catch (err) {
      console.error(err);
      setErrorMsg(err.response?.data?.message || err.message || "Registration failed");
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card glass-panel">
        <h2>Create Account</h2>
        <p>{isSaveFlow ? "Create an account to save your roadmap" : "Start generating AI roadmaps today"}</p>
        
        <form className="auth-form" onSubmit={handleSubmit}>
          <input 
            type="email" 
            placeholder="Email Address" 
            className="auth-input"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
          <input 
            type="password" 
            placeholder="Password (min 6 chars)" 
            className="auth-input"
            minLength={6}
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
          {errorMsg && <p style={{ color: "#f87171", fontSize: "13px", margin: "4px 0" }}>{errorMsg}</p>}
          <button type="submit" className="auth-btn">Sign Up</button>
        </form>

        <Link to={isSaveFlow ? "/login?save=true" : "/login"} className="auth-link">
          Already have an account? <span>Log in</span>
        </Link>
      </div>
    </div>
  );
}

export default Signup;
