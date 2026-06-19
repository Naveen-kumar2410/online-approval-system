import { Router } from "express";
import bcrypt from "bcryptjs";
import { supabase } from "../config/supabase.js";
import { requireAuth, signToken } from "../middleware/auth.js";
import { asyncHandler, HttpError, requireFields } from "../utils/http.js";

const router = Router();

const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  active: user.active,
});

router.post("/login", asyncHandler(async (req, res) => {
  requireFields(req.body, ["email", "password"]);

  const email = String(req.body.email).trim().toLowerCase();
  const { data: user, error } = await supabase
    .from("users")
    .select("id,name,email,password_hash,role,active")
    .eq("email", email)
    .maybeSingle();

  if (error) throw error;
  if (!user || user.active === false) throw new HttpError(401, "Invalid email or password.");

  const passwordOk = await bcrypt.compare(req.body.password, user.password_hash);
  if (!passwordOk) throw new HttpError(401, "Invalid email or password.");

  res.json({ token: signToken(user), user: publicUser(user) });
}));

router.get("/me", requireAuth, asyncHandler(async (req, res) => {
  res.json(publicUser(req.user));
}));

export default router;
