import { apiGet, apiPost, apiPut } from './client'

/** A network (group) of coffee shops. */
export type Company = {
  id: number
  name: string
  blocked: boolean
  blockedReason: string | null
  shopCount: number
  staffCount: number
}

export type ManagedShop = {
  id: number
  name: string
  address: string
  cityId: number
  cityName: string
  status: string
  companyId: number | null
  companyName: string | null
  opensAt?: string | null
  closesAt?: string | null
  latitude?: number | null
  longitude?: number | null
}

export type ShopInput = {
  name: string
  cityId: number
  address: string
  statusCode: string
  companyId: number | null
  /** HH:mm; both null means around the clock. */
  opensAt: string | null
  closesAt: string | null
  latitude: number | null
  longitude: number | null
}

export type ManagedUser = {
  id: number
  email: string
  name: string | null
  phone: string | null
  role: string
  companyId: number | null
  companyName: string | null
  allShops: boolean
  shopIds: number[]
  blocked: boolean
  hasPassword: boolean
  createdAt: string
}

export type AccessInput = {
  role: string
  companyId: number | null
  allShops: boolean
  shopIds: number[]
}

export type UserPage = { items: ManagedUser[]; total: number; page: number; pageCount: number }

/** One entry of the admin action history. */
export type AdminAction = {
  id: number
  createdAt: string
  actorEmail: string
  actorName: string | null
  actorRole: string
  companyId: number | null
  action: string
  target: string | null
  /** One change per line, e.g. «Цена: 1200 → 1400». */
  details: string
}
export type AdminActionPage = { items: AdminAction[]; total: number; page: number; pageCount: number }

export function getAdminActions(companyId: number | null, page: number) {
  const params = new URLSearchParams({ page: String(page) })
  if (companyId != null) params.set('companyId', String(companyId))
  return apiGet<AdminActionPage>(`/manage/actions?${params}`)
}

export const getCompanies = () => apiGet<Company[]>('/manage/companies')
export const createCompany = (name: string) => apiPost<Company>('/manage/companies', { name }, true)
export const renameCompany = (id: number, name: string) => apiPut<void>(`/manage/companies/${id}`, { name })
export const blockCompany = (id: number, reason: string) => apiPost<void>(`/manage/companies/${id}/block`, { reason }, true)
export const unblockCompany = (id: number) => apiPost<void>(`/manage/companies/${id}/unblock`, undefined, true)

export const getManagedShops = () => apiGet<ManagedShop[]>('/manage/shops')
export const createShop = (input: ShopInput) => apiPost<ManagedShop>('/manage/shops', input, true)
export const updateShop = (id: number, input: ShopInput) => apiPut<ManagedShop>(`/manage/shops/${id}`, input)

export function getManagedUsers(filter: { query: string; role: string; companyId: number | null; page: number }) {
  const params = new URLSearchParams({ query: filter.query, role: filter.role, page: String(filter.page) })
  if (filter.companyId != null) params.set('companyId', String(filter.companyId))
  return apiGet<UserPage>(`/manage/users?${params}`)
}
export const createUser = (input: { email: string; name: string; access: AccessInput }) =>
  apiPost<ManagedUser>('/manage/users', input, true)
export const updateAccess = (id: number, input: AccessInput) => apiPut<ManagedUser>(`/manage/users/${id}/access`, input)
export const blockUser = (id: number) => apiPost<void>(`/manage/users/${id}/block`, undefined, true)
export const unblockUser = (id: number) => apiPost<void>(`/manage/users/${id}/unblock`, undefined, true)
export const setUserPassword = (id: number, password: string) => apiPut<void>(`/manage/users/${id}/password`, { password })
