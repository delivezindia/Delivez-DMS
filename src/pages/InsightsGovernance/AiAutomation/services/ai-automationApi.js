import apiClient from '@/services/apiClient.js'

// AI & Automation API calls
export const aiAutomationApi = {
  list: (params) => apiClient.get('/ai-automation', { params }),
}
