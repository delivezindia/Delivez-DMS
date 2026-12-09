import apiClient from '@/services/apiClient.js'

// Fleet Management API calls
export const fleetManagementApi = {
  list: (params) => apiClient.get('/fleet-management', { params }),
}
