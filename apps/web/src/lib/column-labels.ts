const LABELS: Record<string, string> = {
  id: "Record ID",
  tenant_id: "Tenant",
  user_account_id: "User account",
  actor_user_account_id: "Actor",
  owner_user_account_id: "Owner",
  assignee_user_account_id: "Assignee",
  submitted_by: "Submitted by",
  scope_type: "Scope type",
  scope_id: "Scope",
  created_at: "Created",
  updated_at: "Updated",
  occurred_at: "When",
  status: "Status",
  title: "Title",
  name: "Name",
  legal_name: "Legal name",
  description: "Description",
  source_module: "Source module",
  source_kind: "Source kind",
  source_id: "Source record",
  object_type: "Object type",
  object_id: "Object ID",
  object_key: "Storage key",
  checksum_sha256: "Checksum",
  action: "Action",
  parent_department_id: "Parent department",
  department_id: "Department",
  workforce_member_id: "Staff member",
  employment_id: "Employment",
  responsibility: "Responsibility",
};

export function columnLabel(key: string): string {
  if (LABELS[key]) return LABELS[key];
  return key
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}