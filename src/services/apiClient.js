import axios from 'axios'
import { API_BASE_URL, USE_API } from '@/config/env.js'
import { getAccessToken } from '@/services/dmsApi.js'

const apiClient = axios.create({ baseURL: API_BASE_URL })

// api mode: the DMS access token (memory only). demo mode: the dummy token.
apiClient.interceptors.request.use((config) => {
  const token = USE_API ? getAccessToken() : (localStorage.getItem('dms_token') ?? sessionStorage.getItem('dms_token'))
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export default apiClient
