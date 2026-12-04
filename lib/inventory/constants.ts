export const ADMIN_PRODUCT_STOCK_CHANNEL = 'admin:product-stock'
export const STOCK_UPDATED_EVENT = 'stock_updated'

export const STOCK_ADJUSTMENT_REASONS = {
  restock: 'restock',
  damaged: 'damaged',
  returned: 'returned',
  correction: 'correction',
  sample: 'sample',
} as const

export const STOCK_MOVEMENT_REASONS = [
  'opening_balance',
  ...Object.values(STOCK_ADJUSTMENT_REASONS),
  'order_confirmed',
  'order_cancelled',
  'return_restocked',
] as const

export type StockAdjustmentReason = (typeof STOCK_ADJUSTMENT_REASONS)[keyof typeof STOCK_ADJUSTMENT_REASONS]
export type StockMovementReason = (typeof STOCK_MOVEMENT_REASONS)[number]
