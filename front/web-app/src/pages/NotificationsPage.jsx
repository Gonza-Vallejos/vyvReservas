import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellOff, BellRing, Bus, CheckCheck, CreditCard, Share, Smartphone, Ticket } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { notificacionService, mensajeDeError } from '../services/api';
import { EVENTO_CAMBIO, activarPush, avisarCambio, desactivarPush, estadoPush } from '../services/push';
import { PROFILES } from '../constants/profiles';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import SkeletonCard from '../components/ui/SkeletonCard';
import './NotificationsPage.css';

const ICONOS = {
  reserva_creada: Ticket,
  viaje_manana: Bus,
  pago_pendiente: CreditCard,
};

/** "Recién", "Hace 5 min", "Hoy 14:30", "Ayer 09:10", "12/12 18:00". */
const cuando = (iso) => {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '';
  const min = Math.round((Date.now() - fecha.getTime()) / 60000);
  if (min < 1) return 'Recién';
  if (min < 60) return `Hace ${min} min`;
  const hora = fecha.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  const hoy = new Date();
  const ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
  if (fecha.toDateString() === hoy.toDateString()) return `Hoy ${hora}`;
  if (fecha.toDateString() === ayer.toDateString()) return `Ayer ${hora}`;
  return `${fecha.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })} ${hora}`;
};

/** Tarjeta para activar las notificaciones en este dispositivo. */
const ActivarEnEsteDispositivo = () => {
  const [estado, setEstado] = useState(null);
  const [trabajando, setTrabajando] = useState(false);

  useEffect(() => { estadoPush().then(setEstado); }, []);

  const activar = async () => {
    setTrabajando(true);
    try {
      await activarPush();
      toast.success('Listo: vas a recibir los avisos en este dispositivo');
    } catch (error) {
      toast.error(error?.response ? mensajeDeError(error, 'No se pudieron activar las notificaciones') : error.message);
    } finally {
      setEstado(await estadoPush());
      setTrabajando(false);
    }
  };

  const desactivar = async () => {
    setTrabajando(true);
    await desactivarPush();
    setEstado(await estadoPush());
    setTrabajando(false);
    toast.success('No vas a recibir más avisos en este dispositivo');
  };

  if (!estado || estado === 'no-soportado') return null;

  if (estado === 'instalar-ios') {
    return (
      <section className="notif-activar notif-activar--info" aria-label="Notificaciones en iPhone">
        <Smartphone size={22} aria-hidden="true" />
        <div>
          <strong>¿Querés recibir los avisos en tu iPhone?</strong>
          <p>
            Agregá la web a tu pantalla de inicio: tocá <Share size={14} aria-label="Compartir" /> <b>Compartir</b> y
            después <b>Agregar a inicio</b>. Abrila desde ese ícono y activá las notificaciones acá.
          </p>
        </div>
      </section>
    );
  }

  if (estado === 'bloqueado') {
    return (
      <section className="notif-activar notif-activar--warn" aria-label="Notificaciones bloqueadas">
        <BellOff size={22} aria-hidden="true" />
        <div>
          <strong>Las notificaciones están bloqueadas en este navegador</strong>
          <p>Para recibir avisos, habilitalas desde el candado junto a la dirección de la web (Permisos → Notificaciones).</p>
        </div>
      </section>
    );
  }

  if (estado === 'activado') {
    return (
      <section className="notif-activar notif-activar--ok" aria-label="Notificaciones activadas">
        <BellRing size={22} aria-hidden="true" />
        <div>
          <strong>Avisos activados en este dispositivo</strong>
          <p>Te avisamos cuando reservás, el día antes de viajar y si falta pagar el pasaje.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={desactivar} loading={trabajando}>Desactivar</Button>
      </section>
    );
  }

  return (
    <section className="notif-activar" aria-label="Activar notificaciones">
      <Bell size={22} aria-hidden="true" />
      <div>
        <strong>Recibí los avisos como un mensaje</strong>
        <p>Te avisamos cuando reservás, el día antes de viajar y si falta pagar el pasaje, aunque no tengas la web abierta.</p>
      </div>
      <Button size="sm" onClick={activar} loading={trabajando}>Activar</Button>
    </section>
  );
};

const NotificationsPage = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  const esCliente = Number(user?.perfil_id ?? user?.perfilId) === PROFILES.CLIENTE;

  /** Pide la lista y la aplica (si `sigueActivo()` todavía es true). */
  const pedirLista = useCallback((sigueActivo = () => true) =>
    notificacionService.listar()
      .then(({ data }) => {
        if (!sigueActivo()) return;
        setLista(Array.isArray(data?.data) ? data.data : []);
        setError(null);
      })
      .catch((err) => {
        if (sigueActivo()) setError(mensajeDeError(err, 'No se pudieron cargar las notificaciones'));
      })
      .finally(() => {
        if (sigueActivo()) setCargando(false);
      }), []);

  const cargar = useCallback(() => { pedirLista(); }, [pedirLista]);

  useEffect(() => {
    if (authLoading) return undefined;
    if (!user) {
      navigate('/login', { state: { from: '/notificaciones' } });
      return undefined;
    }
    let activo = true;
    pedirLista(() => activo);
    return () => { activo = false; };
  }, [authLoading, user, navigate, pedirLista]);

  // Si llega un aviso con la página abierta, se recarga.
  useEffect(() => {
    window.addEventListener(EVENTO_CAMBIO, cargar);
    return () => window.removeEventListener(EVENTO_CAMBIO, cargar);
  }, [cargar]);

  const abrir = (n) => {
    if (!n.leida) {
      setLista((prev) => prev.map((x) => (x.id === n.id ? { ...x, leida: true } : x)));
      notificacionService.marcarLeida(n.id).then(avisarCambio).catch(() => {});
    }
    if (n.reservaId && esCliente) navigate(`/confirmacion/${n.reservaId}`);
  };

  const leerTodas = () => {
    setLista((prev) => prev.map((x) => ({ ...x, leida: true })));
    notificacionService.marcarTodas().then(avisarCambio).catch(() => cargar());
  };

  const hayNoLeidas = lista.some((n) => !n.leida);

  return (
    <div className="container notif-page">
      <header className="notif-page__header">
        <div className="notif-page__header-icon" aria-hidden="true"><Bell size={26} /></div>
        <h1 className="notif-page__title">Notificaciones</h1>
        {hayNoLeidas && (
          <Button variant="ghost" size="sm" onClick={leerTodas} className="notif-page__read-all">
            <CheckCheck size={16} aria-hidden="true" /> Marcar todas como leídas
          </Button>
        )}
      </header>

      {user && <ActivarEnEsteDispositivo />}

      {authLoading || cargando ? (
        <div className="notif-page__list"><SkeletonCard /><SkeletonCard /></div>
      ) : error ? (
        <EmptyState icon={BellOff} title="No se pudieron cargar los avisos" description={error} action={{ label: 'Reintentar', onClick: cargar }} />
      ) : lista.length === 0 ? (
        <EmptyState icon={Bell} title="Sin notificaciones" description="Acá vas a ver los avisos de tus reservas y viajes." />
      ) : (
        <ul className="notif-page__list">
          {lista.map((n) => {
            const Icono = ICONOS[n.tipo] || Bell;
            const clickeable = !n.leida || (n.reservaId && esCliente);
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => abrir(n)}
                  className={`notif-item ${n.leida ? '' : 'notif-item--unread'}`}
                  disabled={!clickeable}
                  aria-label={`${n.leida ? '' : 'No leída. '}${n.titulo}. ${n.mensaje}`}
                >
                  <span className="notif-item__icon" aria-hidden="true"><Icono size={18} /></span>
                  <span className="notif-item__body">
                    <span className="notif-item__top">
                      <span className="notif-item__title">{n.titulo}</span>
                      <span className="notif-item__time">{cuando(n.createdAt)}</span>
                    </span>
                    <span className="notif-item__text">{n.mensaje}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default NotificationsPage;
