import apiClient from '@/services/apiClient.js'

// Crew Management API calls
export const crewManagementApi = {
  list: (params) => apiClient.get('/crew-management', { params }),
}
