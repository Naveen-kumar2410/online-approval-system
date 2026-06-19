import { Router } from "express";
import bcrypt from "bcryptjs";
import { supabase } from "../config/supabase.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError, requireFields } from "../utils/http.js";
import { normalizeRole } from "../utils/requests.js";

const router = Router();

const selectUserFields = "id,name,email,role,active,created_at";

router.get("/", requireAuth, asyncHandler(async (_req, res) => {
  const { data, error } = await supabase
    .from("users")
    .select(selectUserFields)
    .order("created_at", { ascending: false });
  if (error) throw error;
  res.json(data || []);
}));

router.post("/", asyncHandler(async (req, res) => {
  requireFields(req.body, ["email", "password"]);

  const email = String(req.body.email).trim().toLowerCase();
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const payload = {
    name: req.body.name || email.split("@")[0],
    email,
    password_hash: passwordHash,
    role: normalizeRole(req.body.role),
    active: req.body.active ?? true,
  };

  const { data, error } = await supabase
    .from("users")
    .insert(payload)
    .select(selectUserFields)
    .single();

  if (error?.code === "23505") throw new HttpError(409, "Email is already registered.");
  if (error) throw error;
  res.status(201).json(data);
}));

router.put("/:id", requireAuth, asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.name !== undefined) updates.name = req.body.name;
  if (req.body.role !== undefined) updates.role = normalizeRole(req.body.role);
  if (req.body.active !== undefined) updates.active = Boolean(req.body.active);
  if (req.body.password) updates.password_hash = await bcrypt.hash(req.body.password, 12);

  const { data, error } = await supabase
    .from("users")
    .update(updates)
    .eq("id", req.params.id)
    .select(selectUserFields)
    .single();

  if (error) throw error;
  res.json(data);
}));

router.delete("/:id", requireAuth, asyncHandler(async (req, res) => {
  const { error } = await supabase.from("users").delete().eq("id", req.params.id);
  if (error) throw error;
  res.status(204).send();
}));

export default router;
