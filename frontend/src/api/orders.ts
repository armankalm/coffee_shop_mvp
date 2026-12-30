import { apiGet, apiPost } from './client'
import type { ToppingDto } from './products'

export type OrderItemDto = {
  id: number
  productId: number
  productName: string
  toppings: ToppingDto[]
  quantity: number
  /** How many of them are free by bonuses; the price already excludes them. */
  freeQuantity?: number
  price: number
}

export type OrderDto = {
  id: number
  userId: number
  customerName: string
  shopId: number
  shopName: string
  /** Per-shop daily order number (null for legacy orders). */
  dailyNumber: number | null
  /** Local business date the daily number belongs to (ISO date). */
  orderDate: string | null
  status: string
  statusNameRu: string
  /** Made by staff at the counter; the customer cannot cancel it. */
  atCounter?: boolean
  total: number
  rankPercent?: number | null
  rankSavings?: number | null
  rankGift?: string | null
  createdAt: string
  items: OrderItemDto[]
}

export type CreateOrderItemRequest = {
  productId: number
  toppingIds: number[]
  quantity: number
}

export type CreateOrderRequest = {
  shopId: number
  customerName?: string
  /** Staff only: the order is for a guest, not for the staff member. */
  atCounter?: boolean
  /** Staff only: the guest's bonus card number. */
  loyaltyCode?: string
  /** How many coffees to give for free by bonuses. */
  freeCoffees?: number
  rankDiscount?: import('./ranks').Perk
  items: CreateOrderItemRequest[]
}

export function createOrder(request: CreateOrderRequest) {
  return apiPost<OrderDto>('/orders', request, true)
}

export function getUserOrders() {
  return apiGet<OrderDto[]>('/orders')
}

export function getOrderById(orderId: number) {
  return apiGet<OrderDto>(`/orders/${orderId}`)
}

export function cancelOrder(orderId: number) {
  return apiPost<OrderDto>(`/orders/${orderId}/cancel`, undefined, true)
}
