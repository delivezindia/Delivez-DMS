import apiClient from '@/services/apiClient.js'

// Integrations API calls
export const integrationsApi = {
  list: (params) => apiClient.get('/integrations', { params }),
}
