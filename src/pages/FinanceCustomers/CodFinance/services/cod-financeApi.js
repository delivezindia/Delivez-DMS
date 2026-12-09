import apiClient from '@/services/apiClient.js'

// COD & Finance API calls
export const codFinanceApi = {
  list: (params) => apiClient.get('/cod-finance', { params }),
}
