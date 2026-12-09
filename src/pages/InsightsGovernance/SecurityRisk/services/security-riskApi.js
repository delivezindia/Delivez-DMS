import apiClient from '@/services/apiClient.js'

// Security & Risk API calls
export const securityRiskApi = {
  list: (params) => apiClient.get('/security-risk', { params }),
}
