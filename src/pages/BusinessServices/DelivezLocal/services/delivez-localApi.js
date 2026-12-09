import apiClient from '@/services/apiClient.js'

// Delivez Local API calls
export const delivezLocalApi = {
  list: (params) => apiClient.get('/delivez-local', { params }),
}
