import { apiGet, apiPost, apiPut } from './client'

export type Tier = { name: string; threshold: number }
export type Perk = {
  tier: number
  title: string
  monthly: boolean
  discountPercent?: number | null
  giftKind?: 'PRODUCT' | 'TOPPING' | 'ANY_TOPPING' | null
  giftId?: number | null
}
export type Program = {
  enabled: boolean
  includePast: boolean
  idleDays: number
  dropSteps: number
  perks: Perk[]
}
export type Settings = {
  tiers: Tier[]
  program: Program
  reviews: { orderId: number; stars: number; comment: string }[]
}
export type Offer = { perk: Perk; state: 'READY' | 'USED' | 'FUTURE' | 'PRIOR' | 'PAUSED' | 'OTHER' }
export type Progress = {
  userId: number
  tiers: Tier[]
  points: number
  tier: number
  local: { tier: number; idleDays: number; dropSteps: number; nextDrop: string | null; offers: Offer[] } | null
  orders: number
  shops: number
  drinks: number
  history: { reason: string; source: number; earnedAt: string; points: number; shopId: number | null }[]
  inviteCode: string | null
  canInvite: boolean
  reviewable: number[]
}

export const getProgress = (shopId?: number, details = false) =>
  apiGet<Progress>(`/ranks/me?details=${details}${shopId ? '&shopId=' + shopId : ''}`)
export const getSettings = (shopId: number) => apiGet<Settings>(`/ranks/${shopId}/settings`)
export const saveSettings = (shopId: number, program: Program) => apiPut<void>(`/ranks/${shopId}/settings`, program)
export const guestPerks = (shopId: number, code: string, redeem?: Perk) =>
  apiPost<Perk[]>(`/ranks/${shopId}/card`, { code, redeem }, true)
export const applyInvite = (code: string) => apiPost<void>('/ranks/invite', { code }, true)
export const reviewOrder = (orderId: number, stars: number, feedback: string) =>
  apiPost<void>('/ranks/review', { orderId, stars, feedback }, true)
