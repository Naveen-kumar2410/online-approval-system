// src/api/api.js
import axios from "axios";

const API = axios.create({
  baseURL: "http://localhost:8080",
});

export const setAuthToken = (token) => {
  if (!token) return;
  API.defaults.headers.common["Authorization"] = `Bearer ${token}`;
};

export const clearAuth = () => {
  delete API.defaults.headers.common["Authorization"];
};

export default API;
