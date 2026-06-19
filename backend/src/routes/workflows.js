import { Router } from "express";
import { supabase } from "../config/supabase.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, requireFields } from "../utils/http.js";

const router = Router();

const workflowSelect = "id,name,request_type,created_at,workflow_stages(id,stage_name,approver_role,stage_order,assigned_user_ids,created_at)";

const toWorkflowDto = (workflow) => ({
  id: workflow.id,
  name: workflow.name,
  requestType: workflow.request_type,
  requestTypeCode: workflow.request_type,
  createdAt: workflow.created_at,
  stages: (workflow.workflow_stages || [])
    .map((stage) => ({
      id: stage.id,
      stageName: stage.stage_name,
      approverRole: stage.approver_role,
      stageOrder: stage.stage_order,
      assignedUserIds: stage.assigned_user_ids || [],
      createdAt: stage.created_at,
    }))
    .sort((a, b) => a.stageOrder - b.stageOrder),
});

const replaceStages = async (workflowId, stages = []) => {
  const { error: deleteError } = await supabase
    .from("workflow_stages")
    .delete()
    .eq("workflow_id", workflowId);
  if (deleteError) throw deleteError;

  if (!stages.length) return;

  const rows = stages.map((stage, index) => ({
    workflow_id: workflowId,
    stage_name: stage.stageName,
    approver_role: stage.approverRole || null,
    stage_order: Number(stage.stageOrder) || index + 1,
    assigned_user_ids: stage.assignedUserIds || [],
  }));

  const { error } = await supabase.from("workflow_stages").insert(rows);
  if (error) throw error;
};

router.get("/", requireAuth, asyncHandler(async (_req, res) => {
  const { data, error } = await supabase
    .from("workflows")
    .select(workflowSelect)
    .order("created_at", { ascending: false });
  if (error) throw error;
  res.json((data || []).map(toWorkflowDto));
}));

router.post("/", requireAuth, asyncHandler(async (req, res) => {
  requireFields(req.body, ["name", "requestType"]);

  const { data: workflow, error } = await supabase
    .from("workflows")
    .insert({
      name: req.body.name,
      request_type: String(req.body.requestType).trim().toUpperCase(),
    })
    .select("id")
    .single();
  if (error) throw error;

  await replaceStages(workflow.id, req.body.stages || []);

  const { data, error: loadError } = await supabase
    .from("workflows")
    .select(workflowSelect)
    .eq("id", workflow.id)
    .single();
  if (loadError) throw loadError;
  res.status(201).json(toWorkflowDto(data));
}));

router.put("/:id", requireAuth, asyncHandler(async (req, res) => {
  requireFields(req.body, ["name", "requestType"]);

  const { error } = await supabase
    .from("workflows")
    .update({
      name: req.body.name,
      request_type: String(req.body.requestType).trim().toUpperCase(),
    })
    .eq("id", req.params.id);
  if (error) throw error;

  await replaceStages(req.params.id, req.body.stages || []);

  const { data, error: loadError } = await supabase
    .from("workflows")
    .select(workflowSelect)
    .eq("id", req.params.id)
    .single();
  if (loadError) throw loadError;
  res.json(toWorkflowDto(data));
}));

router.delete("/:id", requireAuth, asyncHandler(async (req, res) => {
  const { error } = await supabase.from("workflows").delete().eq("id", req.params.id);
  if (error) throw error;
  res.status(204).send();
}));

export default router;
