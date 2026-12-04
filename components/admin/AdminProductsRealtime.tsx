'use client'

import { useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useRealtimeTable, type AdminRealtimeListener } from '@/lib/hooks/useRealtimeTable'
import { ADMIN_PRODUCT_STOCK_CHANNEL } from '@/lib/inventory/constants'

export default function AdminProductsRealtime() {
  const router = useRouter()

  const refreshProducts = useCallback(() => {
    router.refresh()
  }, [router])

  const handleOrderChange = useCallback((change: Parameters<AdminRealtimeListener['onChange']>[0]) => {
    if (
      change.event === 'UPDATE' &&
      (change.record?.fulfillment_status === 'confirmed' || change.record?.fulfillment_status === 'cancelled')
    ) {
      router.refresh()
    }
  }, [router])

  const listeners = useMemo<AdminRealtimeListener[]>(() => [
    {
      id: 'products-stock-order-confirmation',
      source: 'postgres_changes',
      table: 'orders',
      events: ['UPDATE'],
      onChange: handleOrderChange,
    },
  ], [handleOrderChange])

  useRealtimeTable({
    channelName: ADMIN_PRODUCT_STOCK_CHANNEL,
    listeners,
    onConnected: refreshProducts,
    onConnectionError: refreshProducts,
  })

  return null
}
