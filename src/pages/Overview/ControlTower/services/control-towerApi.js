import apiClient from '@/services/apiClient.js'

// Control Tower API calls
export const controlTowerApi = {
  list: (params) => apiClient.get('/control-tower', { params }),
}
