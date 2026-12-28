import { apiGet, apiPost } from './client'

/** Category whose products count on the bonus card. */
export const COFFEE_CATEGORY = 'COFFEE'

export type BonusCardDto = {
  /** Number shown as a QR code. */
  code: string
  /** Paid coffees needed for a free one. */
  goal: number
  /** Collected towards the next free coffee, 0..goal-1. */
  progress: number
  /** Free coffees available now. */
  rewards: number
  /** Will be added when the current orders are handed out. */
  pending: number
}

export type ScannedCardDto = Pick<BonusCardDto, 'goal' | 'progress' | 'rewards'> & { customerName: string }

export function getMyBonusCard() {
  return apiGet<BonusCardDto>('/loyalty/me')
}

/** Staff only. */
export function scanBonusCard(code: string) {
  return apiPost<ScannedCardDto>('/loyalty/scan', { code }, true)
}
