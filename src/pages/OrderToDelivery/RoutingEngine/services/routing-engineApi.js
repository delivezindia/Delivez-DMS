import apiClient from '@/services/apiClient.js'

// Routing Engine API calls
export const routingEngineApi = {
  list: (params) => apiClient.get('/routing-engine', { params }),
}
