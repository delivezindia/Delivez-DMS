import apiClient from '@/services/apiClient.js'

// Exceptions & NDR API calls
export const exceptionsNdrApi = {
  list: (params) => apiClient.get('/exceptions-ndr', { params }),
}
