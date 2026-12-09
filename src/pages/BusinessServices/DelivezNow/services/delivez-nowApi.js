import apiClient from '@/services/apiClient.js'

// Delivez Now API calls
export const delivezNowApi = {
  list: (params) => apiClient.get('/delivez-now', { params }),
}
