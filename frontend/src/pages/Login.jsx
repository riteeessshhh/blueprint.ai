import { useState, useContext } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { updateGoal } from "../api/agent";
import "./Auth.css";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const { login } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const isSaveFlow = new URLSearchParams(location.search).get("save") === "true";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    try {
      const user = await login(email, password);

      if (isSaveFlow) {
        const goalId = localStorage.getItem("goalId");
        if (goalId && user && user._id) {
          await updateGoal(goalId, { userId: user._id });
          navigate("/dashboard");
          return;
        }
      }
      navigate("/profile");
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Invalid email or password");
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card glass-panel">
        <h2>Welcome Back</h2>
        <p>{isSaveFlow ? "Log in to save your roadmap to your profile" : "Login to access your saved roadmaps"}</p>
        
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
            placeholder="Password" 
            className="auth-input"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
          {errorMsg && <p style={{ color: "#f87171", fontSize: "13px", margin: "4px 0" }}>{errorMsg}</p>}
          <button type="submit" className="auth-btn">Log In</button>
        </form>

        <Link to={isSaveFlow ? "/signup?save=true" : "/signup"} className="auth-link">
          Don't have an account? <span>Sign up</span>
        </Link>
      </div>
    </div>
  );
}

export default Login;
