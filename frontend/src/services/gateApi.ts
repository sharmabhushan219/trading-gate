import axios from 'axios'

export const apiBaseUrl = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export const api = axios.create({
  baseURL: apiBaseUrl || undefined
})

export interface RuleResult {
  passed: boolean
  message: string
}

export interface GateResponse {
  status: 'LOCKED' | 'READY' | 'OPEN'
  direction: 'LONG' | 'SHORT' | null
  rules?: {
    trend: RuleResult
    rsi: RuleResult
    macd: RuleResult
    resistance: RuleResult
    breakout: RuleResult
  }
  resistance: number | null
  support: number | null
  entryPrice: number | null
  stopLoss: number | null
  target: number | null
  success?: boolean
  message?: string
  error?: string
}

export const fetchGateStatus = async (selectedRules?: string[]): Promise<GateResponse> => {
  const params = selectedRules?.length ? { rules: selectedRules.join(',') } : undefined
  const response = await api.get('/api/gate', { params })
  return response.data
}
