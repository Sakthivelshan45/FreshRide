import type { Database } from '@/types/database'

type CodOrderPaymentState = Pick<
  Database['public']['Tables']['orders']['Row'],
  'payment_method' | 'status' | 'fulfillment_status'
>

export function canMarkCodOrderPaid(order: CodOrderPaymentState) {
  return order.payment_method === 'cod' &&
    order.status === 'created' &&
    order.fulfillment_status !== 'cancelled' &&
    order.fulfillment_status !== 'refunded'
}
