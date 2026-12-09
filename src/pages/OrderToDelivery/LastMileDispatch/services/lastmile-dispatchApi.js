import apiClient from '@/services/apiClient.js'

// Last-mile Dispatch API calls
export const lastmileDispatchApi = {
  list: (params) => apiClient.get('/lastmile-dispatch', { params }),
}
