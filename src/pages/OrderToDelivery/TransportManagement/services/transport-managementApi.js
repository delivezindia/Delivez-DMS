import apiClient from '@/services/apiClient.js'

// Transport Management API calls
export const transportManagementApi = {
  list: (params) => apiClient.get('/transport-management', { params }),
}
