export type Permission = string

export const ROLE_PERMISSIONS = {
  USER: ['orders:read', 'orders:create', 'orders:cancel'],
  BARISTA: ['orders:read', 'orders:update-status', 'orders:print'],
  MANAGER: ['orders:*', 'products:*', 'shops:*'],
  ADMIN: ['orders:*', 'products:*', 'shops:*', 'users:*', 'roles:*'],
  SUPER_ADMIN: ['*'],
} as const satisfies Record<string, readonly Permission[]>

export type KnownRole = keyof typeof ROLE_PERMISSIONS

export const KITCHEN_BOARD_PERMISSION = 'orders:update-status'
export const PRODUCTS_MANAGE_PERMISSION = 'products:update'
/** Shops and staff of one's own network. */
export const NETWORK_MANAGE_PERMISSION = 'users:update'
/** All networks, blocking and passwords. */
export const COMPANIES_MANAGE_PERMISSION = 'companies:update'

export function getRolePermissions(role: string | null | undefined): readonly Permission[] {
  if (!role) return []

  const normalizedRole = role.trim().toUpperCase() as KnownRole
  return ROLE_PERMISSIONS[normalizedRole] ?? []
}

function permissionMatches(grantedPermission: Permission, requestedPermission: Permission) {
  if (grantedPermission === requestedPermission || grantedPermission === '*') {
    return true
  }

  if (!grantedPermission.endsWith(':*')) {
    return false
  }

  return requestedPermission.startsWith(grantedPermission.slice(0, -1))
}

/**
 * Where a user should land right after login when no explicit destination was
 * requested: staff (those who can advance orders) go to their workspace,
 * regular customers to the shop locations screen.
 */
const ROLE_TITLES: Record<string, string> = {
  BARISTA: 'Бариста',
  MANAGER: 'Менеджер',
  ADMIN: 'Администратор',
  SUPER_ADMIN: 'Супер-админ',
}

/** Russian title of a staff role, for headings in the staff workspace. */
export function staffRoleTitle(role: string | null | undefined) {
  return ROLE_TITLES[(role ?? '').trim().toUpperCase()] ?? 'Сотрудник'
}

export function defaultLandingPath(role: string | null | undefined) {
  if (hasPermission(role, COMPANIES_MANAGE_PERMISSION)) return '/manage'
  return hasPermission(role, KITCHEN_BOARD_PERMISSION) ? '/staff' : '/locations'
}

export function hasPermission(
  role: string | null | undefined,
  permission: Permission,
  permissions?: readonly Permission[] | null,
) {
  const grantedPermissions = permissions ?? getRolePermissions(role)

  return grantedPermissions.some((grantedPermission) => permissionMatches(grantedPermission, permission))
}
