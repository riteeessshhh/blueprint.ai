import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const API = axios.create({
  baseURL: `${API_BASE}/auth`
});

export const login = (email, password) => API.post("/login", { email, password });
export const register = (email, password) => API.post("/register", { email, password });
