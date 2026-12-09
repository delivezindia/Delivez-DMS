import apiClient from '@/services/apiClient.js'

// Administration API calls
export const administrationApi = {
  list: (params) => apiClient.get('/administration', { params }),
}
