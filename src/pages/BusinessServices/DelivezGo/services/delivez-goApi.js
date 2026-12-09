import apiClient from '@/services/apiClient.js'

// Delivez Go API calls
export const delivezGoApi = {
  list: (params) => apiClient.get('/delivez-go', { params }),
}
