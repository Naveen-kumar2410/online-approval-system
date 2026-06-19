const SLA_HOURS = {
  HARDWARE: { HIGH: 24, MEDIUM: 48, LOW: 48 },
  SOFTWARE: { HIGH: 12, MEDIUM: 24, LOW: 24 },
};

export const normalizeRole = (role = "USER") => String(role).trim().toUpperCase() || "USER";

export const normalizeUrgency = (urgency = "MEDIUM") => {
  const value = String(urgency).trim().toUpperCase();
  if (value === "HIGH" || value === "LOW") return value;
  return "MEDIUM";
};

export const estimateSlaHours = (requestTypeCode, urgency) => {
  const type = String(requestTypeCode || "").trim().toUpperCase();
  const level = normalizeUrgency(urgency);
  return SLA_HOURS[type]?.[level] || (level === "HIGH" ? 24 : 72);
};

export const buildSlaDeadline = (requestTypeCode, urgency) => {
  const hours = estimateSlaHours(requestTypeCode, urgency);
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
};

export const priorityScore = (urgency) => {
  const scores = { HIGH: 90, MEDIUM: 55, LOW: 25 };
  return scores[normalizeUrgency(urgency)] || scores.MEDIUM;
};
