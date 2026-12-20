import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { notificacionService } from '../services/api';
import { EVENTO_CAMBIO, avisarCambio } from '../services/push';
import '../pages/NotificationsPage.css';

/**
 * Campanita del encabezado con la cantidad de avisos sin leer.
 * Se actualiza al cambiar de página, al volver a la pestaña y cuando llega un push.
 */
const NotificationBell = ({ className = '' }) => {
  const [cantidad, setCantidad] = useState(0);
  const location = useLocation();

  const actualizar = useCallback(() => {
    notificacionService.contarNoLeidas()
      .then(({ data }) => setCantidad(Number(data?.data?.cantidad) || 0))
      .catch(() => {});
  }, []);

  useEffect(() => { actualizar(); }, [actualizar, location.pathname]);

  useEffect(() => {
    const alVolver = () => { if (document.visibilityState === 'visible') actualizar(); };
    window.addEventListener(EVENTO_CAMBIO, actualizar);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.removeEventListener(EVENTO_CAMBIO, actualizar);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [actualizar]);

  const etiqueta = cantidad > 0 ? `Notificaciones, ${cantidad} sin leer` : 'Notificaciones';
  return (
    <Link to="/notificaciones" className={`notif-bell ${className}`} aria-label={etiqueta} title="Notificaciones">
      <Bell size={20} aria-hidden="true" />
      {cantidad > 0 && <span className="notif-bell__badge" aria-hidden="true">{cantidad > 9 ? '9+' : cantidad}</span>}
    </Link>
  );
};

/**
 * Mensajes del service worker: llegó un push (actualizar la campanita) o se tocó
 * una notificación con la web abierta (ir a la página del aviso).
 */
export const PushMessagesListener = () => {
  const navigate = useNavigate();

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const alRecibir = (event) => {
      const msg = event.data || {};
      if (msg.tipo === 'vyv:notificacion') avisarCambio();
      if (msg.tipo === 'vyv:abrir') {
        if (msg.notificacionId) {
          notificacionService.marcarLeida(msg.notificacionId).then(avisarCambio).catch(() => {});
        }
        // Solo rutas internas.
        if (typeof msg.url === 'string' && msg.url.startsWith('/') && !msg.url.startsWith('//')) navigate(msg.url);
      }
    };
    navigator.serviceWorker.addEventListener('message', alRecibir);
    return () => navigator.serviceWorker.removeEventListener('message', alRecibir);
  }, [navigate]);

  return null;
};

export default NotificationBell;
