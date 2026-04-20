import { useEffect, useState } from 'react'
import { apiBaseUrl, getStoredAuthToken } from '../services/gateApi'

interface LivePricePayload {
  price?: unknown
}

export const useLivePriceStream = (enabled = true) => {
  const [livePrice, setLivePrice] = useState<number | null>(null)
  const [isConnected, setIsConnected] = useState(false)

  useEffect(() => {
    if (!enabled) return

    const token = getStoredAuthToken()
    if (!token) return

    const streamBaseUrl = apiBaseUrl || window.location.origin
    const source = new EventSource(`${streamBaseUrl}/api/stream/prices?token=${encodeURIComponent(token)}`)

    const onPrice = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data) as LivePricePayload
        const parsedPrice = typeof payload.price === 'number' ? payload.price : Number(payload.price)
        if (!Number.isNaN(parsedPrice) && Number.isFinite(parsedPrice)) {
          setLivePrice(parsedPrice)
        }
      } catch (error) {
        console.warn('Failed to parse live price stream payload', error)
      }
    }

    source.onopen = () => {
      setIsConnected(true)
    }

    source.onerror = () => {
      setIsConnected(false)
    }

    source.addEventListener('price', onPrice as EventListener)

    return () => {
      source.removeEventListener('price', onPrice as EventListener)
      source.close()
      setIsConnected(false)
    }
  }, [enabled])

  return { livePrice, isConnected }
}
