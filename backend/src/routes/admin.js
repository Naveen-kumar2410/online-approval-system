import { Router } from "express";
import { supabase } from "../config/supabase.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";
import { decideRequest, toRequestDto } from "./requests.js";

const router = Router();

const requestSelect = `
  id,title,description,request_type_code,urgency,status,current_stage_order,
  assigned_to,created_by,created_by_id,priority_score,sla_deadline,escalated,
  approval_comment,created_at,updated_at,
  request_comments(id,author,message,created_at)
`;

router.use(requireAuth, requireRole("ADMIN"));

router.get("/requests", asyncHandler(async (_req, res) => {
  const { data, error } = await supabase
    .from("requests")
    .select(requestSelect)
    .order("created_at", { ascending: false });
  if (error) throw error;
  res.json((data || []).map(toRequestDto));
}));

router.post("/requests/:id/force-decision", asyncHandler(async (req, res) => {
  const data = await decideRequest({
    requestId: req.params.id,
    decision: req.body.decision,
    comment: req.body.comment,
    actor: req.user,
    force: true,
  });
  res.json(data);
}));

export default router;
