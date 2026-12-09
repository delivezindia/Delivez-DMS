import apiClient from '@/services/apiClient.js'

// Master Data API calls
export const masterDataApi = {
  list: (params) => apiClient.get('/master-data', { params }),
}
