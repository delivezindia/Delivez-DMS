import apiClient from '@/services/apiClient.js'

// Delivez One API calls
export const delivezOneApi = {
  list: (params) => apiClient.get('/delivez-one', { params }),
}
