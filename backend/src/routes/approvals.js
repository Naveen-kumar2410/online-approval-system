import { Router } from "express";
import { supabase } from "../config/supabase.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";
import { decideRequest, toRequestDto } from "./requests.js";

const router = Router();

const requestSelect = `
  id,title,description,request_type_code,urgency,status,current_stage_order,
  assigned_to,created_by,created_by_id,priority_score,sla_deadline,escalated,
  approval_comment,created_at,updated_at,
  request_comments(id,author,message,created_at)
`;

const approvalQuery = (user) =>
  supabase
    .from("requests")
    .select(requestSelect)
    .or(`assigned_to.ilike.%${user.email}%,created_by_id.eq.${user.id}`)
    .order("created_at", { ascending: false });

router.get("/my", requireAuth, asyncHandler(async (req, res) => {
  const status = String(req.query.status || "ALL").toUpperCase();
  let query = approvalQuery(req.user);
  if (status !== "ALL") query = query.eq("status", status);

  const { data, error } = await query;
  if (error) throw error;
  res.json((data || []).map(toRequestDto));
}));

router.get("/requests", requireAuth, asyncHandler(async (req, res) => {
  let query = supabase
    .from("requests")
    .select(requestSelect)
    .order("created_at", { ascending: false });

  if (String(req.user.role).toUpperCase() !== "ADMIN") {
    query = query.or(`assigned_to.ilike.%${req.user.email}%,created_by_id.eq.${req.user.id}`);
  }

  const { data, error } = await query;
  if (error) throw error;
  res.json((data || []).map(toRequestDto));
}));

router.post("/requests/:id/decision", requireAuth, asyncHandler(async (req, res) => {
  const data = await decideRequest({
    requestId: req.params.id,
    decision: req.body.decision,
    comment: req.body.comment,
    actor: req.user,
  });
  res.json(data);
}));

router.post("/requests/:id/resubmit", requireAuth, asyncHandler(async (req, res) => {
  const { data, error } = await supabase
    .from("requests")
    .update({
      status: "PENDING",
      current_stage_order: 1,
      approval_comment: "",
      updated_at: new Date().toISOString(),
    })
    .eq("id", req.params.id)
    .select(requestSelect)
    .single();
  if (error) throw error;

  await supabase.from("request_comments").insert({
    request_id: req.params.id,
    author: req.user.email,
    message: "Resubmitted request",
  });

  res.json(toRequestDto(data));
}));

export default router;
