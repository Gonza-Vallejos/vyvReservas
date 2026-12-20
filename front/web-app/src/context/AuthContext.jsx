import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getProfileId } from '../constants/profiles';
import { authService } from '../services/api';
import { desactivarPush, sincronizarPush } from '../services/push';

/**
 * Sesión del usuario.
 *
 * La sesión vive en una cookie httpOnly que pone el backend en el login: el front no
 * guarda el token en ningún lado. Al arrancar se pregunta a GET /auth/me quién es el
 * usuario (401 = no hay sesión). Entre pestañas se sincroniza con un evento en storage.
 */
const AuthContext = createContext(null);
const AUTH_SYNC_KEY = 'vyv_auth_sync';

const clearSessionStorage = () => {
  try {
    window.sessionStorage.clear();
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
};

// Versiones anteriores guardaban el JWT y el usuario en localStorage: se limpian.
const borrarDatosViejos = () => {
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  } catch {
    // Ignore storage errors
  }
};

const broadcastAuthChange = (action) => {
  try {
    window.localStorage.setItem(AUTH_SYNC_KEY, JSON.stringify({ action, at: Date.now() }));
  } catch {
    // Cross-tab synchronization is best effort.
  }
};

// eslint-disable-next-line react-refresh/only-export-components
export const normalizeUser = (userData) => {
  if (!userData) return null;
  const perfilId = Number(
    userData.perfil_id ??
    userData.perfilId ??
    getProfileId(userData.perfil)
  );
  // El backend manda `empresa_id`; se exponen los alias que usa el resto de la web.
  const empresaId = userData.empresa_id ?? userData.id_empresa ?? userData.idEmpresa ?? null;
  return {
    ...userData,
    perfil_id: perfilId,
    perfilId: perfilId,
    empresa_id: empresaId,
    id_empresa: empresaId,
    idEmpresa: empresaId,
  };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearLocalSession = useCallback(() => {
    borrarDatosViejos();
    setUser(null);
    clearSessionStorage();
  }, []);

  /** Consulta al backend quién es el usuario de la cookie de sesión. */
  const refreshSession = useCallback(async () => {
    try {
      const response = await authService.currentSession();
      const normalized = normalizeUser(response.data?.data?.usuario);
      setUser(normalized);
      return normalized;
    } catch (err) {
      if (err.response?.status === 401) setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    borrarDatosViejos();

    const handleExpired = () => {
      clearLocalSession();
      broadcastAuthChange('logout');
    };

    const handleStorage = (event) => {
      if (event.key !== AUTH_SYNC_KEY || !event.newValue) return;
      try {
        const { action } = JSON.parse(event.newValue);
        if (action === 'logout') clearLocalSession();
        if (action === 'login') refreshSession();
      } catch {
        // Ignore malformed cross-tab messages.
      }
    };

    window.addEventListener('vyv:auth-expired', handleExpired);
    window.addEventListener('storage', handleStorage);

    let active = true;
    const loadInitialSession = async () => {
      await refreshSession();
      if (active) setLoading(false);
    };
    loadInitialSession();

    return () => {
      active = false;
      window.removeEventListener('vyv:auth-expired', handleExpired);
      window.removeEventListener('storage', handleStorage);
    };
  }, [clearLocalSession, refreshSession]);

  /** Se llama después de un login exitoso (la cookie ya quedó puesta por el backend). */
  const login = (userData) => {
    setUser(normalizeUser(userData));
    broadcastAuthChange('login');
  };

  const logout = () => {
    clearLocalSession();
    broadcastAuthChange('logout');
    // Primero se da de baja este navegador (necesita la sesión), después se cierra la sesión.
    desactivarPush().finally(() => authService.logout().catch(() => {}));
  };

  // Con sesión: si este navegador ya tenía las notificaciones activadas, se registra
  // para esta cuenta (por ejemplo, después de volver a iniciar sesión).
  const userId = user?.id;
  useEffect(() => {
    if (userId) sincronizarPush();
  }, [userId]);

  return (
    <AuthContext.Provider value={{ user, login, logout, loading, refreshSession }}>
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
