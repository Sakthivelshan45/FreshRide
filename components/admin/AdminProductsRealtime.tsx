'use client'

import { useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useRealtimeTable, type AdminRealtimeListener } from '@/lib/hooks/useRealtimeTable'

export default function AdminProductsRealtime() {
  const router = useRouter()

  const refreshProducts = useCallback(() => {
    router.refresh()
  }, [router])

  const handleOrderChange = useCallback((change: Parameters<AdminRealtimeListener['onChange']>[0]) => {
    if (change.event === 'UPDATE' && change.record?.fulfillment_status === 'confirmed') {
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
    channelName: 'admin:product-stock',
    listeners,
    onConnected: refreshProducts,
    onConnectionError: refreshProducts,
  })

  return null
}
