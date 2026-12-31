// A screen's own readOnly comes from its menu; some of its buttons call another menu's API (Sorting sends run sheets,
// Line-haul records an arrival...). This says whether the signed-in role can edit that other menu, so such a button is
// shown only to someone the server will let through.
import { useAuth } from '@/context/AuthContext.jsx'
import { permOf } from '@/config/permissions.js'

export const useCanEdit = (moduleId) => {
  const { user } = useAuth() || {}
  return permOf(user?.role, moduleId) === 'edit'
}
