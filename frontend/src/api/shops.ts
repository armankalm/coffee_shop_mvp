import { apiGet } from './client'

export type CityDto = {
  id: number
  name: string
  region: string
}

export type CoffeeShopDto = {
  branding?: import('../branding/theme').Branding | null
  id: number
  name: string
  city: CityDto
  address: string
  status: string
  statusNameRu: string
  /** Daily hours as HH:mm; null means around the clock. */
  opensAt?: string | null
  closesAt?: string | null
  /** Whether customers can order right now, by the server clock. Null in staff responses. */
  openNow?: boolean | null
  latitude?: number | null
  longitude?: number | null
}

export function getCities() {
  return apiGet<CityDto[]>('/cities')
}

export function getShopsByCity(cityId: number) {
  return apiGet<CoffeeShopDto[]>(`/cities/${cityId}/shops`)
}

export function getShopsGroupedByCity() {
  return apiGet<Record<string, CoffeeShopDto[]>>('/shops')
}

export function getShopById(shopId: number) {
  return apiGet<CoffeeShopDto>(`/shops/${shopId}`)
}

export function searchShops(query: string) {
  return apiGet<CoffeeShopDto[]>(`/shops/search?query=${encodeURIComponent(query)}`)
}
