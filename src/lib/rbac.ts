import { getUserRoles } from "./db";
import type { EnterpriseRole } from "./types";

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export async function assertRole(email: string, role: EnterpriseRole): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new Error("Approver email is required");

  const roles = await getUserRoles(normalized);
  const hasRole = roles.some((row) => row.role === role || row.role === "admin");
  if (!hasRole) {
    throw new Error(`${normalized} is not authorized for ${role}`);
  }
}

export function roleFromPath(value: string): EnterpriseRole {
  const role = value === "editorial" ? "editor" : value;
  const allowed: EnterpriseRole[] = [
    "writer",
    "editor",
    "brand",
    "legal",
    "vp",
    "corpcomms",
    "scheduler",
    "auditor",
    "admin",
  ];
  if (!allowed.includes(role as EnterpriseRole)) {
    throw new Error(`Unknown role: ${value}`);
  }
  return role as EnterpriseRole;
}
