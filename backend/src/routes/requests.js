import { Router } from "express";
import { supabase } from "../config/supabase.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError, requireFields } from "../utils/http.js";
import { buildSlaDeadline, estimateSlaHours, normalizeUrgency, priorityScore } from "../utils/requests.js";

const router = Router();

const requestSelect = `
  id,title,description,request_type_code,urgency,status,current_stage_order,
  assigned_to,created_by,created_by_id,priority_score,sla_deadline,escalated,
  approval_comment,created_at,updated_at,
  request_comments(id,author,message,created_at)
`;

export const toRequestDto = (request) => ({
  id: request.id,
  title: request.title,
  description: request.description,
  requestTypeCode: request.request_type_code,
  type: request.request_type_code,
  urgency: request.urgency,
  status: request.status,
  state: request.status,
  currentStageOrder: request.current_stage_order,
  stageNumber: request.current_stage_order,
  currentStage: request.current_stage_order,
  assignedTo: request.assigned_to,
  createdBy: request.created_by,
  createdById: request.created_by_id,
  requester: request.created_by,
  requesterEmail: request.created_by,
  priorityScore: request.priority_score,
  slaDeadline: request.sla_deadline,
  slaHours: estimateSlaHours(request.request_type_code, request.urgency),
  escalated: request.escalated,
  approvalComment: request.approval_comment,
  createdAt: request.created_at,
  updatedAt: request.updated_at,
  comments: (request.request_comments || []).map((comment) => ({
    id: comment.id,
    author: comment.author,
    message: comment.message,
    createdAt: comment.created_at,
  })),
});

const getWorkflowForType = async (requestTypeCode) => {
  const { data, error } = await supabase
    .from("workflows")
    .select("id,workflow_stages(id,stage_name,approver_role,stage_order,assigned_user_ids)")
    .eq("request_type", requestTypeCode)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
};

const resolveAssignedTo = async (workflow, stageOrder) => {
  const stage = (workflow?.workflow_stages || []).find((item) => Number(item.stage_order) === Number(stageOrder));
  if (!stage) return null;

  const assignedIds = stage.assigned_user_ids || [];
  if (assignedIds.length) {
    const { data, error } = await supabase
      .from("users")
      .select("email")
      .in("id", assignedIds)
      .eq("active", true);
    if (error) throw error;
    return (data || []).map((user) => user.email).join(", ");
  }

  if (stage.approver_role) {
    const { data, error } = await supabase
      .from("users")
      .select("email")
      .eq("role", stage.approver_role)
      .eq("active", true)
      .limit(3);
    if (error) throw error;
    return (data || []).map((user) => user.email).join(", ");
  }

  return null;
};

const loadRequest = async (id) => {
  const { data, error } = await supabase
    .from("requests")
    .select(requestSelect)
    .eq("id", id)
    .single();
  if (error) throw error;
  return toRequestDto(data);
};

router.get("/", requireAuth, asyncHandler(async (req, res) => {
  let query = supabase
    .from("requests")
    .select(requestSelect)
    .order("created_at", { ascending: false });

  if (String(req.user.role).toUpperCase() !== "ADMIN") {
    query = query.or(`created_by_id.eq.${req.user.id},assigned_to.ilike.%${req.user.email}%`);
  }

  const { data, error } = await query;
  if (error) throw error;
  res.json((data || []).map(toRequestDto));
}));

router.post("/", requireAuth, asyncHandler(async (req, res) => {
  requireFields(req.body, ["title", "requestTypeCode"]);

  const requestTypeCode = String(req.body.requestTypeCode).trim().toUpperCase();
  const urgency = normalizeUrgency(req.body.urgency);
  const workflow = await getWorkflowForType(requestTypeCode);
  const firstStage = (workflow?.workflow_stages || []).sort((a, b) => a.stage_order - b.stage_order)[0];
  const currentStageOrder = firstStage?.stage_order || 1;
  const assignedTo = await resolveAssignedTo(workflow, currentStageOrder);

  const { data, error } = await supabase
    .from("requests")
    .insert({
      title: req.body.title,
      description: req.body.description || "",
      request_type_code: requestTypeCode,
      urgency,
      status: "PENDING",
      current_stage_order: currentStageOrder,
      assigned_to: assignedTo,
      created_by: req.user.email,
      created_by_id: req.user.id,
      priority_score: priorityScore(urgency),
      sla_deadline: buildSlaDeadline(requestTypeCode, urgency),
    })
    .select(requestSelect)
    .single();

  if (error) throw error;

  await supabase.from("request_comments").insert({
    request_id: data.id,
    author: req.user.email,
    message: "Submitted request",
  });

  res.status(201).json(toRequestDto(data));
}));

router.get("/:id/workflow", requireAuth, asyncHandler(async (req, res) => {
  const request = await loadRequest(req.params.id);
  const workflow = await getWorkflowForType(request.requestTypeCode);

  const stages = (workflow?.workflow_stages || [])
    .map((stage) => ({
      id: stage.id,
      stageName: stage.stage_name,
      approverRole: stage.approver_role,
      stageOrder: stage.stage_order,
      assignedUserIds: stage.assigned_user_ids || [],
    }))
    .sort((a, b) => a.stageOrder - b.stageOrder);

  res.json(stages);
}));

export const decideRequest = async ({ requestId, decision, comment, actor, force = false }) => {
  const request = await loadRequest(requestId);
  const normalizedDecision = String(decision || "").toUpperCase();
  if (!["APPROVED", "REJECTED"].includes(normalizedDecision)) {
    throw new HttpError(400, "Decision must be APPROVED or REJECTED.");
  }
  if (["APPROVED", "REJECTED"].includes(String(request.status).toUpperCase())) {
    throw new HttpError(409, "Request is already finalized.");
  }

  let updates = {
    status: normalizedDecision,
    approval_comment: comment || "",
    updated_at: new Date().toISOString(),
  };

  if (normalizedDecision === "APPROVED" && !force) {
    const workflow = await getWorkflowForType(request.requestTypeCode);
    const stages = (workflow?.workflow_stages || []).sort((a, b) => a.stage_order - b.stage_order);
    const currentIndex = stages.findIndex((stage) => Number(stage.stage_order) === Number(request.currentStageOrder));
    const nextStage = stages[currentIndex + 1];
    if (nextStage) {
      updates = {
        ...updates,
        status: "PENDING",
        current_stage_order: nextStage.stage_order,
        assigned_to: await resolveAssignedTo(workflow, nextStage.stage_order),
      };
    }
  }

  const { data, error } = await supabase
    .from("requests")
    .update(updates)
    .eq("id", requestId)
    .select(requestSelect)
    .single();
  if (error) throw error;

  await supabase.from("request_comments").insert({
    request_id: requestId,
    author: actor?.email || "System",
    message: comment || `${normalizedDecision.toLowerCase()} by ${actor?.email || "system"}`,
  });

  return toRequestDto(data);
};

export default router;
