import apiClient from './apiClient.js'

export const login = (credentials) => apiClient.post('/auth/login', credentials)
