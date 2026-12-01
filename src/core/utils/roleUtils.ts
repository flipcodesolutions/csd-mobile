export type AppRole =
  | 'Super Admin'
  | 'Sales Manager'
  | 'Sales Executive'
  | 'Backoffice'
  | 'Accountant';

/**
 * Normalizes backend/legacy role slugs (including "receptionist") into canonical UI roles.
 */
export function normalizeAppRole(
  role?: string | { title?: string; name?: string } | null,
): AppRole {
  const raw =
    typeof role === 'object' && role !== null
      ? role.title || role.name || 'Super Admin'
      : role || 'Super Admin';
  const key = String(raw)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (key === 'sales_executive' || key === 'executive' || key === 'sales') {
    return 'Sales Executive';
  }
  if (key === 'sales_manager' || key === 'manager') {
    return 'Sales Manager';
  }
  if (key === 'receptionist' || key === 'backoffice' || key === 'back_office') {
    return 'Backoffice';
  }
  if (key === 'accountant') {
    return 'Accountant';
  }
  return 'Super Admin';
}

/**
 * Formats a raw role string or object for display ("receptionist" -> "Backoffice").
 */
export function formatRoleDisplayName(
  role?: string | { title?: string; name?: string } | null,
): string {
  const raw =
    typeof role === 'object' && role !== null
      ? role.title || role.name || ''
      : role || '';
  const trimmed = String(raw).trim();
  if (!trimmed) return 'Super Admin';

  const key = trimmed.toLowerCase().replace(/[\s-]+/g, '_');
  if (key === 'receptionist' || key === 'backoffice' || key === 'back_office') {
    return 'Backoffice';
  }
  return trimmed;
}

/**
 * Strictly checks whether the given role has Super Admin privileges.
 */
export function isSuperAdminRole(
  role?: string | { title?: string; name?: string } | null,
): boolean {
  const raw =
    typeof role === 'object' && role !== null
      ? role.title || role.name || ''
      : role || '';
  const key = String(raw)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  return key === 'super_admin' || key === 'superadmin' || key === 'admin';
}

