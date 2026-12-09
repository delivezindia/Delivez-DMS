import apiClient from '@/services/apiClient.js'

// Quality & Compliance API calls
export const qualityComplianceApi = {
  list: (params) => apiClient.get('/quality-compliance', { params }),
}
