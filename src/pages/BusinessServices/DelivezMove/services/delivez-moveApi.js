import apiClient from '@/services/apiClient.js'

// Delivez Move API calls
export const delivezMoveApi = {
  list: (params) => apiClient.get('/delivez-move', { params }),
}
