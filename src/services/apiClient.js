import axios from 'axios'
import { API_BASE_URL } from '@/config/env.js'

const apiClient = axios.create({ baseURL: API_BASE_URL })

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('dms_token') ?? sessionStorage.getItem('dms_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export default apiClient
