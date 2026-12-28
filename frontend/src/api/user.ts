import type { AuthResponse } from './auth'
import { apiGet, apiPatch, apiPut } from './client'
import type { CoffeeShopDto } from './shops'

export type UserDto = {
  id: number
  email: string
  name: string | null
  phone: string | null
  role: string
  createdAt: string
  coffeeShopId: number | null
  coffeeShopName: string | null
  coffeeShop: CoffeeShopDto | null
  /** Shops of the user's network they can work in. */
  assignedShops?: CoffeeShopDto[] | null
  companyName?: string | null
  hasPassword?: boolean
}

export type UpdateProfileRequest = {
  name?: string
  phone?: string
}

export function getCurrentUser() {
  return apiGet<UserDto>('/users/me')
}

export function updateProfile(request: UpdateProfileRequest) {
  return apiPatch<UserDto>('/users/me', request)
}

/** Signs out other devices; the returned session replaces the current one. */
export function changePassword(currentPassword: string, newPassword: string) {
  return apiPut<AuthResponse>('/users/me/password', { currentPassword: currentPassword || null, newPassword })
}
