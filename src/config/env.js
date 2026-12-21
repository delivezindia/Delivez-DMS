export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api'
export const APP_NAME = import.meta.env.VITE_APP_NAME ?? 'Delivez DMS'
// DMS backend (Backend/src/dms), e.g. https://api.example.com/api/dms/v1. In development "/api" is proxied to the local backend.
export const DMS_API_URL = (import.meta.env.VITE_DMS_API_URL ?? '/api/dms/v1').replace(/\/+$/, '')
// 'api' = real DMS sign-in through the backend (default). 'demo' = the dummy accounts, no backend (frontend-only build).
export const AUTH_MODE = import.meta.env.VITE_AUTH_MODE === 'demo' ? 'demo' : 'api'
export const USE_API = AUTH_MODE === 'api'
