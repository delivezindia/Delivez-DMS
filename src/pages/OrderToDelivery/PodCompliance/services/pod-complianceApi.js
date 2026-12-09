import apiClient from '@/services/apiClient.js'

// POD & Compliance API calls
export const podComplianceApi = {
  list: (params) => apiClient.get('/pod-compliance', { params }),
}
