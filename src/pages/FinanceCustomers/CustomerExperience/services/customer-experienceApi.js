import apiClient from '@/services/apiClient.js'

// Customer Experience API calls
export const customerExperienceApi = {
  list: (params) => apiClient.get('/customer-experience', { params }),
}
