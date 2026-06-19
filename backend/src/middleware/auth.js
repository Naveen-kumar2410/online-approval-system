import jwt from "jsonwebtoken";
import { supabase } from "../config/supabase.js";
import { HttpError } from "../utils/http.js";

export const signToken = (user) =>
  jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );

export const requireAuth = async (req, _res, next) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) throw new HttpError(401, "Authentication required.");

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const { data, error } = await supabase
      .from("users")
      .select("id,name,email,role,active,created_at")
      .eq("id", payload.sub)
      .maybeSingle();

    if (error) throw error;
    if (!data || data.active === false) throw new HttpError(401, "Invalid or inactive user.");

    req.user = data;
    next();
  } catch (err) {
    next(err.status ? err : new HttpError(401, "Invalid or expired token."));
  }
};

export const requireRole = (...roles) => (req, _res, next) => {
  const allowed = roles.map((role) => role.toUpperCase());
  if (!req.user || !allowed.includes(String(req.user.role).toUpperCase())) {
    next(new HttpError(403, "Access denied."));
    return;
  }
  next();
};
