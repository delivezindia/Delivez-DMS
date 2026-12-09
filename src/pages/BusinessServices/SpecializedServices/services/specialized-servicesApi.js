import apiClient from '@/services/apiClient.js'

// Specialized Services API calls
export const specializedServicesApi = {
  list: (params) => apiClient.get('/specialized-services', { params }),
}
