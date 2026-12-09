import apiClient from '@/services/apiClient.js'

// Returns & RTO API calls
export const returnsRtoApi = {
  list: (params) => apiClient.get('/returns-rto', { params }),
}
