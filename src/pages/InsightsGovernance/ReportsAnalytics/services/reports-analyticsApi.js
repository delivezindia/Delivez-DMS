import apiClient from '@/services/apiClient.js'

// Reports & Analytics API calls
export const reportsAnalyticsApi = {
  list: (params) => apiClient.get('/reports-analytics', { params }),
}
