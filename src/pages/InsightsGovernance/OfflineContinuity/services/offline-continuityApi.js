import apiClient from '@/services/apiClient.js'

// Offline & Continuity API calls
export const offlineContinuityApi = {
  list: (params) => apiClient.get('/offline-continuity', { params }),
}
