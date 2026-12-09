import apiClient from '@/services/apiClient.js'

// Live Tracking API calls
export const liveTrackingApi = {
  list: (params) => apiClient.get('/live-tracking', { params }),
}
