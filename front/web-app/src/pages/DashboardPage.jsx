import { useState, useEffect, useMemo, useCallback, useId, useRef, lazy, Suspense } from 'react';
import { useAuth } from '../context/AuthContext';
import { PROFILES } from '../constants/profiles';
import { usePermissions, getProfileInfo } from '../hooks/usePermissions';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Bus, Users, TrendingUp, Plus, Edit, Trash2, X,
  UserCheck, Truck, Building2, Settings, DollarSign, UserPlus, ShieldCheck,
  BookmarkCheck, ArrowRight, Menu, MapPin, Phone, Mail, IdCard, CreditCard, Link2,
  Home, UserRound, LogOut, Copy, Repeat, Calendar, ChevronLeft, ChevronRight
} from 'lucide-react';
import { viajeService, transporteService, empresaService, reservaService, usuarioService, pagoService } from '../services/api';
import InteractiveChart from '../components/InteractiveChart';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import InputField from '../components/ui/InputField';
import LocationAutocomplete from '../components/LocationAutocomplete';
import EmptyState from '../components/ui/EmptyState';
import SkeletonCard from '../components/ui/SkeletonCard';
import PagosPanel from '../components/dashboard/PagosPanel';

const RouteMapModal = lazy(() => import('../components/maps/RouteMapModal'));
import toast from 'react-hot-toast';

const formatISODate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const parseISODate = (isoStr) => {
  if (!isoStr) return new Date();
  if (isoStr instanceof Date) return new Date(isoStr.getTime());
  const str = String(isoStr).split('T')[0];
  const parts = str.split('-').map(Number);
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  }
  return new Date();
};

const addDaysToISODate = (isoStr, days = 7) => {
  if (!isoStr) return '';
  const [year, month, day] = isoStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return formatISODate(date);
};

const getDaysRange = (anchorInput = new Date(), numDays = 14) => {
  const anchorDate = parseISODate(anchorInput);
  const day = anchorDate.getDay();
  const diffToMonday = (day === 0 ? -6 : 1) - day;
  const monday = new Date(anchorDate);
  monday.setDate(anchorDate.getDate() + diffToMonday);
  monday.setHours(12, 0, 0, 0);

  const labels = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  return Array.from({ length: numDays }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return {
      label: labels[d.getDay()],
      date: d,
      iso: formatISODate(d),
      dayNumber: d.getDate(),
      monthLabel: monthNames[d.getMonth()],
    };
  });
};

const getWeekDays = (anchorDate = new Date()) => {
  return getDaysRange(anchorDate, 7);
};

const formatCurrency = (value) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  }).format(Number(value) || 0);

const formatTime = (time) => (time ? time.substring(0, 5) : '--:--');

const getChoferId = (ch) =>
  ch?.usuarioEmpresaId ??
  ch?.usuarioEmpresa_id ??
  ch?.usuarioEmpresas?.[0]?.id ??
  ch?.UsuarioEmpresas?.[0]?.id ??
  ch?.id;

const getProfileId = (u) => {
  const value = u?.Usuario?.perfil_id ?? u?.Usuario?.perfilId ?? u?.usuario?.perfilId ?? u?.perfil_id ?? u?.perfilId;
  return value == null ? null : Number(value);
};

const getFullName = (u) => {
  const nombre = u?.Usuario?.nombre || u?.usuario?.nombre || u?.nombre || '';
  const apellido = u?.Usuario?.apellido || u?.usuario?.apellido || u?.apellido || '';
  return `${nombre} ${apellido}`.trim() || 'Sin nombre';
};

const getRoleLabel = (perfilId) => {
  if (perfilId === PROFILES.CHOFER) return 'Chofer';
  if (perfilId === PROFILES.MOSTRADOR) return 'Mostrador';
  if (perfilId === PROFILES.EMPRESA) return 'Dueño';
  if (perfilId === PROFILES.ADMINISTRADOR) return 'Administrador';
  if (perfilId === PROFILES.CLIENTE) return 'Cliente';
  return 'Usuario';
};

// Empresa a la que pertenece cada registro (los listados del admin la traen incluida).
const empresaIdDeViaje = (v) => v?.MedioTransporte?.empresa_id ?? v?.MedioTransporte?.Empresa?.id ?? null;
const empresaIdDeReserva = (r) => r?.empresa?.id ?? empresaIdDeViaje(r?.Viaje);
const empresaIdDeUsuario = (u) => u?.empresa?.id ?? u?.id_empresa ?? null;
const pasajerosDeReserva = (r) => r?.Pasajeros?.length || 1;

const PERFILES_FILTRO = [
  { id: '', label: 'Todos' },
  { id: 2, label: 'Clientes' },
  { id: 5, label: 'Dueños' },
  { id: 3, label: 'Mostrador' },
  { id: 4, label: 'Choferes' },
  { id: 1, label: 'Administradores' },
];

const getRoleBadgeVariant = (perfilId) => {
  if (perfilId === PROFILES.CHOFER) return 'primary';
  if (perfilId === PROFILES.MOSTRADOR) return 'accent';
  if (perfilId === PROFILES.EMPRESA || perfilId === PROFILES.ADMINISTRADOR) return 'success';
  return 'default';
};

const WeekDayNav = ({ selected, onSelect, tripCounts = {} }) => {
  const [anchorDate, setAnchorDate] = useState(() => parseISODate(selected || formatISODate(new Date())));
  const navScrollRef = useRef(null);
  const todayIso = formatISODate(new Date());

  useEffect(() => {
    if (!selected) return;
    const currentDays = getDaysRange(anchorDate, 14);
    const inRange = currentDays.some((d) => d.iso === selected);
    if (!inRange) {
      setAnchorDate(parseISODate(selected));
    }
  }, [selected]);

  useEffect(() => {
    if (navScrollRef.current) {
      const activeEl = navScrollRef.current.querySelector('.dashboard-week-nav__btn--active');
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
  }, [selected]);

  const days = useMemo(() => getDaysRange(anchorDate, 14), [anchorDate]);

  const handlePrevWeek = () => {
    const prev = new Date(anchorDate);
    prev.setDate(anchorDate.getDate() - 7);
    setAnchorDate(prev);
  };

  const handleNextWeek = () => {
    const next = new Date(anchorDate);
    next.setDate(anchorDate.getDate() + 7);
    setAnchorDate(next);
  };

  const handleGoToday = () => {
    const today = new Date();
    setAnchorDate(today);
    onSelect(formatISODate(today));
  };

  const handleDateChange = (e) => {
    const val = e.target.value;
    if (val) {
      onSelect(val);
      setAnchorDate(parseISODate(val));
    }
  };

  const rangeStart = days[0];
  const rangeEnd = days[days.length - 1];
  const rangeTitle = `${rangeStart.dayNumber} ${rangeStart.monthLabel} — ${rangeEnd.dayNumber} ${rangeEnd.monthLabel} ${rangeEnd.date.getFullYear()}`;

  return (
    <div className="dashboard-week-nav-container">
      <div className="dashboard-week-nav-header">
        <div className="dashboard-week-nav-title-wrap">
          <span className="dashboard-week-nav-title">
            <Calendar size={16} className="dashboard-week-nav-title-icon" aria-hidden="true" />
            {rangeTitle}
          </span>
          <span className="dashboard-week-nav-subtitle">Mostrando 14 días (2 semanas)</span>
        </div>

        <div className="dashboard-week-nav-controls">
          <button
            type="button"
            className="dashboard-week-nav-ctrl-btn"
            onClick={handlePrevWeek}
            title="Semana anterior (-7 días)"
            aria-label="Semana anterior"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span className="dashboard-week-nav-ctrl-text">Ant.</span>
          </button>

          <button
            type="button"
            className={`dashboard-week-nav-ctrl-btn dashboard-week-nav-ctrl-btn--today ${selected === todayIso ? 'dashboard-week-nav-ctrl-btn--today-active' : ''}`}
            onClick={handleGoToday}
            title="Ir al día de hoy"
            aria-label="Ir al día de hoy"
          >
            Hoy
          </button>

          <button
            type="button"
            className="dashboard-week-nav-ctrl-btn"
            onClick={handleNextWeek}
            title="Semana siguiente (+7 días)"
            aria-label="Semana siguiente"
          >
            <span className="dashboard-week-nav-ctrl-text">Sig.</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>

          <div className="dashboard-week-nav-picker" title="Elegir una fecha específica en el calendario">
            <Calendar size={14} className="dashboard-week-nav-picker__icon" aria-hidden="true" />
            <span className="dashboard-week-nav-picker__label">Ir a fecha:</span>
            <input
              type="date"
              value={selected}
              onChange={handleDateChange}
              className="dashboard-week-nav-picker__input"
              aria-label="Seleccionar fecha"
            />
          </div>
        </div>
      </div>

      <div
        className="dashboard-week-nav"
        role="tablist"
        aria-label="Días para filtrar viajes"
        ref={navScrollRef}
      >
        {days.map((day) => {
          const isSelected = day.iso === selected;
          const isToday = day.iso === todayIso;
          const count = tripCounts[day.iso] || 0;

          return (
            <button
              key={day.iso}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-label={`${day.label} ${day.dayNumber} ${day.monthLabel}${isToday ? ' (Hoy)' : ''}${count > 0 ? `, ${count} viajes` : ''}`}
              onClick={() => onSelect(day.iso)}
              className={`dashboard-week-nav__btn ${isSelected ? 'dashboard-week-nav__btn--active' : ''
                } ${isToday && !isSelected ? 'dashboard-week-nav__btn--today' : ''} ${count > 0 && !isSelected ? 'dashboard-week-nav__btn--has-trips' : ''
                }`}
            >
              <span className="dashboard-week-nav__label">{day.label}</span>
              <span className="dashboard-week-nav__number">{day.dayNumber}</span>
              <span className="dashboard-week-nav__month">{day.monthLabel}</span>
              {isToday && <span className="dashboard-week-nav__today">Hoy</span>}
              {count > 0 && (
                <span className={`dashboard-week-nav__badge ${isSelected ? 'dashboard-week-nav__badge--active' : ''}`}>
                  {count} {count === 1 ? 'viaje' : 'viajes'}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const SelectField = ({ id, label, value, onChange, required = false, children, placeholder }) => {
  const fallbackId = useId();
  const selectId = id || fallbackId;
  return (
    <div className="dashboard-select-field">
      {label && (
        <label htmlFor={selectId} className="dashboard-select-field__label">
          {label}
          {required && <span className="dashboard-select-field__required" aria-hidden="true">*</span>}
        </label>
      )}
      <div className="dashboard-select-field__wrapper">
        <select
          id={selectId}
          value={value}
          onChange={onChange}
          required={required}
          className="dashboard-select-field__input"
        >
          {placeholder && <option value="">{placeholder}</option>}
          {children}
        </select>
      </div>
    </div>
  );
};

const Modal = ({ children, title, subtitle, onClose, className = '' }) => (
  <div className="dashboard-modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
    <Card className={`dashboard-modal-card ${className}`} padded={false} onClick={(e) => e.stopPropagation()}>
      <div className="dashboard-modal-header">
        <div>
          {title && <h2 className="dashboard-modal-title">{title}</h2>}
          {subtitle && <p className="dashboard-modal-subtitle">{subtitle}</p>}
        </div>
        <Button variant="ghost" size="sm" ariaLabel="Cerrar" onClick={onClose} className="dashboard-modal-close">
          <X size={20} />
        </Button>
      </div>
      {children}
    </Card>
  </div>
);

const StatCard = ({ icon: Icon, label, value, variant = 'default' }) => (
  <Card className={`dashboard-stat dashboard-stat--${variant}`}>
    <div className="dashboard-stat__icon" aria-hidden="true">
      <Icon size={24} />
    </div>
    <div>
      <p className="dashboard-stat__label">{label}</p>
      <p className="dashboard-stat__value">{value}</p>
    </div>
  </Card>
);

const DashboardTable = ({ headers, children, caption }) => (
  <div className="table-responsive-container">
    <table className="dashboard-table">
      {caption && <caption className="sr-only">{caption}</caption>}
      <thead>
        <tr>
          {headers.map((h, i) => (
            <th key={i} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);

const IconButton = ({ icon: Icon, label, onClick, variant = 'default', disabled = false, type = 'button' }) => {
  const variantClass = variant === 'danger' ? 'dashboard-icon-btn--danger' : '';
  return (
    <button
      type={type}
      className={`dashboard-icon-btn ${variantClass}`}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
    >
      <Icon size={18} />
    </button>
  );
};

const SidebarSection = ({ label }) => <div className="dashboard-sidebar__section">{label}</div>;

const SidebarItem = ({ icon: Icon, label, badgeCount, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`dashboard-sidebar__item ${active ? 'dashboard-sidebar__item--active' : ''}`}
    aria-current={active ? 'page' : undefined}
  >
    <span className="dashboard-sidebar__item-inner">
      <Icon size={20} aria-hidden="true" />
      <span>{label}</span>
    </span>
    {badgeCount !== undefined && badgeCount > 0 && (
      <span className="dashboard-sidebar__badge">{badgeCount}</span>
    )}
  </button>
);

const DashboardPage = () => {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  const tabFromUrl = searchParams.get('tab') || location.state?.tab;
  const [activeTab, setActiveTab] = useState(tabFromUrl || 'resumen');

  useEffect(() => {
    const tabParam = searchParams.get('tab') || location.state?.tab;
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [searchParams, location.state]);

  // Resultado de vincular Mercado Pago: el backend vuelve con ?mp=vinculado|cancelado|error|estado-invalido.
  useEffect(() => {
    const mp = searchParams.get('mp');
    if (!mp) return;
    const mensajes = {
      vinculado: ['success', '¡Cuenta de Mercado Pago vinculada!'],
      cancelado: ['error', 'Se canceló la vinculación con Mercado Pago.'],
      'estado-invalido': ['error', 'El enlace de vinculación venció. Volvé a intentarlo.'],
      error: ['error', 'No se pudo vincular la cuenta de Mercado Pago.'],
    };
    const [tipo, texto] = mensajes[mp] || mensajes.error;
    toast[tipo](texto);
    const siguientes = new URLSearchParams(searchParams);
    siguientes.delete('mp');
    setSearchParams(siguientes, { replace: true });
  }, [searchParams, setSearchParams]);
  const [loading, setLoading] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  useEffect(() => {
    const handleToggle = () => {
      setMobileSidebarOpen(prev => !prev);
    };
    window.addEventListener('vv-toggle-dashboard-menu', handleToggle);
    return () => window.removeEventListener('vv-toggle-dashboard-menu', handleToggle);
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('vv-dashboard-sidebar-changed', { detail: { open: mobileSidebarOpen } }));
  }, [mobileSidebarOpen]);

  const [viajes, setViajes] = useState([]);
  const [vehiculos, setVehiculos] = useState([]);
  const [choferes, setChoferes] = useState([]);
  const [empleados, setEmpleados] = useState([]);
  const [reservas, setReservas] = useState([]);
  const [empresas, setEmpresas] = useState([]);
  const [miEmpresa, setMiEmpresa] = useState(null);
  const [allUsers, setAllUsers] = useState([]);
  // Super admin: '' = todas las empresas; si no, el id de la empresa elegida.
  const [empresaFiltro, setEmpresaFiltro] = useState('');
  const [perfilFiltro, setPerfilFiltro] = useState('');
  const [empresaOwners, setEmpresaOwners] = useState({});

  // Estados de Comisiones y Marketplace Mercado Pago
  const [metricasComisiones, setMetricasComisiones] = useState(null);
  const [loadingComisiones, setLoadingComisiones] = useState(false);
  const [editingComisionEmpresa, setEditingComisionEmpresa] = useState(null);
  const [nuevaComisionValor, setNuevaComisionValor] = useState('');
  const [showMpConfigModal, setShowMpConfigModal] = useState(false);
  const [mpManualToken, setMpManualToken] = useState('');

  const [showTripModal, setShowTripModal] = useState(false);
  const [showEditTripModal, setShowEditTripModal] = useState(false);
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [showEmployeeModal, setShowEmployeeModal] = useState(false);
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [showPassengersModal, setShowPassengersModal] = useState(false);
  const [showReservaDetailModal, setShowReservaDetailModal] = useState(false);
  const [showAssignOwnerModal, setShowAssignOwnerModal] = useState(false);
  const [selectedEmpresaForOwner, setSelectedEmpresaForOwner] = useState(null);

  const [selectedTrip, setSelectedTrip] = useState(null);
  const [recorridoViaje, setRecorridoViaje] = useState(null);
  const [selectedReserva, setSelectedReserva] = useState(null);
  const [passengers, setPassengers] = useState([]);
  const [selectedTripDate, setSelectedTripDate] = useState(() => formatISODate(new Date()));
  const [repeatModal, setRepeatModal] = useState({
    isOpen: false,
    mode: 'single',
    trip: null,
    trips: [],
    targetDate: '',
    loading: false,
  });

  const [nuevoViaje, setNuevoViaje] = useState({
    origenLocalidad: '',
    destinoLocalidad: '',
    fechaViaje: '',
    horarioSalida: '',
    precio: '',
    medioTransporte_id: '',
    usuarioEmpresa_id: '',
  });
  const [editingTrip, setEditingTrip] = useState({
    id: null,
    origenLocalidad: '',
    destinoLocalidad: '',
    fechaViaje: '',
    horarioSalida: '',
    precio: '',
    medioTransporte_id: '',
    usuarioEmpresa_id: '',
  });
  const [nuevoVehiculo, setNuevoVehiculo] = useState({
    nombre: '',
    patente: '',
    marca: '',
    cantLugares: 19,
  });
  const [nuevoEmpleado, setNuevoEmpleado] = useState({
    nombre: '',
    apellido: '',
    dni: '',
    email: '',
    usuario: '',
    contrasenia: '',
    perfil_id: '',
  });
  const [nuevaEmpresa, setNuevaEmpresa] = useState({
    nombre: '',
    direccion: '',
    cuit: '',
    telefono: '',
    email: '',
    localidad_id: '',
  });
  const [localidades, setLocalidades] = useState([]);
  // Configuración (dueño): cambios sin guardar sobre los datos de su empresa.
  const [empresaCambios, setEmpresaCambios] = useState({});
  const [guardandoEmpresa, setGuardandoEmpresa] = useState(false);

  const currentProfileId = Number(user?.perfil_id ?? user?.perfilId);
  const isSuperAdmin = currentProfileId === PROFILES.ADMINISTRADOR;
  const isOwner = currentProfileId === PROFILES.EMPRESA;
  const isMostrador = currentProfileId === PROFILES.MOSTRADOR;

  // Solo el usuario Mostrador puede realizar ABM (Alta, Baja y Modificación) en viajes, reservas y flota
  const canABM = isMostrador;

  // Permission helpers
  const { can, isAdmin, isOwner: isOwnerCheck, isStaff, isAtLeast } = usePermissions();

  const [tripViewMode, setTripViewMode] = useState('dia'); // 'dia' | 'todos'

  const filtraEmpresa = isSuperAdmin && empresaFiltro !== '';
  const empresaFiltroId = Number(empresaFiltro);
  const viajesVista = useMemo(
    () => (filtraEmpresa ? viajes.filter((v) => Number(empresaIdDeViaje(v)) === empresaFiltroId) : viajes),
    [viajes, filtraEmpresa, empresaFiltroId]
  );
  const reservasVista = useMemo(
    () => (filtraEmpresa ? reservas.filter((r) => Number(empresaIdDeReserva(r)) === empresaFiltroId) : reservas),
    [reservas, filtraEmpresa, empresaFiltroId]
  );
  const usuariosVista = useMemo(() => {
    let lista = allUsers;
    if (filtraEmpresa) lista = lista.filter((u) => Number(empresaIdDeUsuario(u)) === empresaFiltroId);
    if (perfilFiltro !== '') lista = lista.filter((u) => Number(u.perfil_id) === Number(perfilFiltro));
    return lista;
  }, [allUsers, filtraEmpresa, empresaFiltroId, perfilFiltro]);
  const empresaFiltroNombre = filtraEmpresa
    ? empresas.find((e) => Number(e.id) === empresaFiltroId)?.nombre || `Empresa #${empresaFiltroId}`
    : null;

  const tripCountByDate = useMemo(() => {
    const counts = {};
    viajesVista.forEach((v) => {
      if (!v.fechaViaje) return;
      const d = String(v.fechaViaje).split('T')[0];
      if (d) counts[d] = (counts[d] || 0) + 1;
    });
    return counts;
  }, [viajesVista]);

  const viajesDelDia = useMemo(() => {
    return viajesVista.filter((v) => {
      const tripDate = String(v.fechaViaje).split('T')[0];
      return tripDate === selectedTripDate;
    });
  }, [viajesVista, selectedTripDate]);

  const displayedViajes = useMemo(() => {
    if (tripViewMode === 'todos') {
      return [...viajesVista].sort((a, b) => {
        const dateA = `${String(a.fechaViaje || '').split('T')[0]} ${a.horarioSalida || ''}`;
        const dateB = `${String(b.fechaViaje || '').split('T')[0]} ${b.horarioSalida || ''}`;
        return dateA.localeCompare(dateB);
      });
    }
    return viajesDelDia;
  }, [viajesVista, tripViewMode, viajesDelDia]);

  const reservasActivas = useMemo(() => reservasVista.filter((r) => r.eliminado !== 'si'), [reservasVista]);

  const totalPasajeros = useMemo(() => {
    return reservasActivas.reduce((sum, r) => sum + pasajerosDeReserva(r), 0);
  }, [reservasActivas]);

  const totalIngresos = useMemo(() => {
    return reservasActivas.reduce((sum, r) => {
      const precio = Number(r.Viaje?.precio) || 0;
      const pasajeros = pasajerosDeReserva(r);
      return sum + precio * pasajeros;
    }, 0);
  }, [reservasActivas]);

  const totalCapacidad = useMemo(
    () => vehiculos.reduce((sum, v) => sum + (Number(v.cantLugares) || 0), 0),
    [vehiculos]
  );

  const ocupacion = totalCapacidad > 0 ? Math.round((totalPasajeros / totalCapacidad) * 100) : 0;

  const weekDays = useMemo(() => getWeekDays(), []);

  const weeklyReservations = useMemo(() => {
    return weekDays.map((day) =>
      reservasActivas.filter((r) => String(r.Viaje?.fechaViaje).split('T')[0] === day.iso).length
    );
  }, [reservasActivas, weekDays]);

  const topRoutes = useMemo(() => {
    const map = {};
    reservasActivas.forEach((r) => {
      if (!r.Viaje?.origenLocalidad || !r.Viaje?.destinoLocalidad) return;
      const key = `${r.Viaje.origenLocalidad} → ${r.Viaje.destinoLocalidad}`;
      map[key] = (map[key] || 0) + pasajerosDeReserva(r);
    });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [reservasActivas]);

  // Resumen: lo operativo (hoy, próximas salidas, últimas reservas, pendientes).
  const hoyIso = formatISODate(new Date());
  const fechaDe = (v) => String(v?.fechaViaje || '').split('T')[0];
  const viajesHoy = useMemo(() => viajesVista.filter((v) => fechaDe(v) === hoyIso), [viajesVista, hoyIso]);
  const proximosViajes = useMemo(() => {
    const ahora = `${hoyIso} ${new Date().toTimeString().slice(0, 5)}`;
    return viajesVista
      .map((v) => ({ v, clave: `${fechaDe(v)} ${String(v.horarioSalida || '').slice(0, 5)}` }))
      .filter(({ clave }) => clave >= ahora)
      .sort((a, b) => a.clave.localeCompare(b.clave))
      .slice(0, 6)
      .map(({ v }) => v);
  }, [viajesVista, hoyIso]);
  const ultimasReservas = useMemo(
    () => [...reservasActivas]
      .sort((a, b) => String(b.fechaReserva || '').localeCompare(String(a.fechaReserva || '')) || b.id - a.id)
      .slice(0, 6),
    [reservasActivas]
  );
  const reservasSinPago = useMemo(
    () => reservasActivas.filter((r) => r.pagado === false && fechaDe(r.Viaje) >= hoyIso),
    [reservasActivas, hoyIso]
  );

  // Super admin: ingresos estimados, pasajeros y comisiones por empresa.
  const resumenPorEmpresa = useMemo(() => {
    if (!isSuperAdmin) return [];
    const filas = new Map(
      empresas.map((e) => [Number(e.id), {
        id: Number(e.id), nombre: e.nombre, viajes: 0, reservas: 0, pasajeros: 0,
        ingresosEstimados: 0, cobrado: 0, comision: 0, neto: 0, comisionPorcentaje: null,
      }])
    );
    viajes.forEach((v) => {
      const fila = filas.get(Number(empresaIdDeViaje(v)));
      if (fila) fila.viajes += 1;
    });
    reservas.filter((r) => r.eliminado !== 'si').forEach((r) => {
      const fila = filas.get(Number(empresaIdDeReserva(r)));
      if (!fila) return;
      const pax = pasajerosDeReserva(r);
      fila.reservas += 1;
      fila.pasajeros += pax;
      fila.ingresosEstimados += (Number(r.Viaje?.precio) || 0) * pax;
    });
    (metricasComisiones?.empresas || []).forEach((m) => {
      const fila = filas.get(Number(m.empresaId));
      if (!fila) return;
      fila.cobrado = Number(m.totalRecaudado) || 0;
      fila.comision = Number(m.totalComision) || 0;
      fila.neto = Number(m.totalNeto) || 0;
      fila.comisionPorcentaje = m.comisionPorcentaje;
    });
    return [...filas.values()]
      .filter((f) => !filtraEmpresa || f.id === empresaFiltroId)
      .sort((a, b) => b.ingresosEstimados - a.ingresosEstimados);
  }, [isSuperAdmin, empresas, viajes, reservas, metricasComisiones, filtraEmpresa, empresaFiltroId]);

  // Comisiones filtradas por la empresa elegida.
  const comisionesVista = useMemo(() => {
    if (!metricasComisiones) return null;
    if (!filtraEmpresa) return metricasComisiones;
    const empresasM = (metricasComisiones.empresas || []).filter((e) => Number(e.empresaId) === empresaFiltroId);
    const totalRecaudado = empresasM.reduce((a, e) => a + (Number(e.totalRecaudado) || 0), 0);
    const totalComisiones = empresasM.reduce((a, e) => a + (Number(e.totalComision) || 0), 0);
    return {
      ...metricasComisiones,
      empresas: empresasM,
      ultimasTransacciones: (metricasComisiones.ultimasTransacciones || []).filter((t) => Number(t.empresa?.id) === empresaFiltroId),
      resumen: {
        totalRecaudado,
        totalComisionesPlataforma: totalComisiones,
        totalNetoEmpresas: empresasM.reduce((a, e) => a + (Number(e.totalNeto) || 0), 0),
        comisionPromedioPorcentaje: totalRecaudado > 0
          ? Math.round((totalComisiones / totalRecaudado) * 1000) / 10
          : empresasM[0]?.comisionPorcentaje ?? 10,
      },
    };
  }, [metricasComisiones, filtraEmpresa, empresaFiltroId]);

  const empresasSinMp = useMemo(
    () => (isSuperAdmin ? (comisionesVista?.empresas || []).filter((e) => !e.mpVinculado) : []),
    [isSuperAdmin, comisionesVista]
  );

  const fetchData = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      // La empresa del usuario viene en la sesión (empresa_id). Si no hay, no está asociado a ninguna.
      const empresaId = user.empresa_id ?? null;

      const [vRes, tRes, cRes, eRes, rRes, empListRes, locRes, usersRes] = await Promise.allSettled([
        isSuperAdmin ? viajeService.listarTodas() : (empresaId ? viajeService.obtenerPorEmpresa(empresaId) : Promise.resolve({ data: { data: [] } })),
        isSuperAdmin ? transporteService.listarTodas() : (empresaId ? transporteService.obtenerPorEmpresa(empresaId) : Promise.resolve({ data: { data: [] } })),
        isSuperAdmin ? usuarioService.listarTodos() : (empresaId ? empresaService.obtenerUsuarios(empresaId) : Promise.resolve({ data: { data: [] } })),
        isSuperAdmin ? Promise.resolve({ data: { data: null } }) : (empresaId ? empresaService.obtenerPorId(empresaId) : Promise.resolve({ data: { data: null } })),
        isSuperAdmin ? reservaService.listarTodas() : (empresaId ? reservaService.obtenerPorEmpresa(empresaId) : Promise.resolve({ data: { data: [] } })),
        isSuperAdmin ? empresaService.listarTodas() : Promise.resolve({ data: { data: [] } }),
        isSuperAdmin || isOwner ? viajeService.obtenerLocalidades() : Promise.resolve({ data: { data: [] } }),
        isSuperAdmin ? usuarioService.listarTodos() : Promise.resolve({ data: { data: [] } }),
      ]);

      if (vRes.status === 'fulfilled') setViajes(vRes.value?.data?.data || vRes.value?.data || []);
      if (tRes.status === 'fulfilled') setVehiculos(tRes.value?.data?.data || tRes.value?.data || []);
      if (eRes.status === 'fulfilled') {
        const data = eRes.value?.data?.data ?? eRes.value?.data;
        setMiEmpresa(data || null);
      }
      if (cRes.status === 'fulfilled') {
        const all = cRes.value?.data?.data || cRes.value?.data || [];
        setEmpleados(all.filter((u) => [3, 4].includes(getProfileId(u))));
        let choferList = all.filter((u) => getProfileId(u) === 4);
        if (choferList.length === 0 && empresaId && !isSuperAdmin) {
          try {
            const chFallback = await usuarioService.obtenerChoferesPorEmpresa(empresaId);
            const fallbackData = chFallback.data?.data || chFallback.data || [];
            if (fallbackData.length > 0) choferList = fallbackData;
          } catch (e) {
            console.warn('Fallback choferes error:', e);
          }
        }
        setChoferes(choferList);
      } else {
        try {
          const chRes = isSuperAdmin
            ? await usuarioService.listarTodos()
            : (empresaId ? await usuarioService.obtenerChoferesPorEmpresa(empresaId) : null);
          if (chRes) {
            const lista = chRes.data?.data || [];
            setChoferes(isSuperAdmin ? lista.filter((u) => getProfileId(u) === 4) : lista);
          }
        } catch (e) {
          console.warn('Error cargando choferes:', e);
        }
      }
      if (rRes.status === 'fulfilled') setReservas(rRes.value?.data?.data || rRes.value?.data || []);

      let currentEmpresas = [];
      if (empListRes.status === 'fulfilled') {
        currentEmpresas = empListRes.value?.data?.data || empListRes.value?.data || [];
        setEmpresas(currentEmpresas);
      }

      if (locRes.status === 'fulfilled')
        setLocalidades(locRes.value?.data?.data || locRes.value?.data || []);

      let currentUsers = [];
      if (usersRes.status === 'fulfilled') {
        currentUsers = usersRes.value?.data?.data || usersRes.value?.data || [];
        setAllUsers(currentUsers);
      }

      // Super admin: las métricas de comisiones alimentan "Ganancias por empresa" en Estadísticas.
      if (isSuperAdmin) {
        pagoService.obtenerMetricasComisiones()
          .then((res) => setMetricasComisiones(res.data?.data || res.data || null))
          .catch((e) => console.warn('Error al cargar métricas de comisiones:', e));
      }

      // Si es SuperAdmin, consultar los usuarios asociados a cada empresa para obtener el dueño
      if (isSuperAdmin && currentEmpresas.length > 0) {
        const ownersMap = {};
        await Promise.allSettled(
          currentEmpresas.map(async (emp) => {
            if (emp.dueno) {
              ownersMap[emp.id] = emp.dueno;
              return;
            }
            try {
              const uRes = await empresaService.obtenerUsuarios(emp.id);
              const uList = uRes.data?.data || uRes.data || [];
              const duenoUser = uList.find((u) => Number(u.perfil_id || u.perfilId) === PROFILES.EMPRESA) || null;
              if (duenoUser) {
                ownersMap[emp.id] = duenoUser;
              }
            } catch (e) {
              console.warn(`Error al obtener usuarios de empresa ${emp.id}:`, e);
            }
          })
        );
        if (Object.keys(ownersMap).length > 0) {
          setEmpresaOwners((prev) => ({ ...prev, ...ownersMap }));
        }
      }
    } catch (error) {
      console.error('Error al cargar datos del dashboard:', error);
      toast.error('Error al cargar datos del panel');
    } finally {
      setLoading(false);
    }
  }, [user, isOwner, isSuperAdmin]);

  const fetchMetricasComisiones = useCallback(async () => {
    try {
      setLoadingComisiones(true);
      const res = await pagoService.obtenerMetricasComisiones();
      setMetricasComisiones(res.data?.data || res.data || null);
    } catch (err) {
      console.error('Error al cargar métricas de comisiones:', err);
    } finally {
      setLoadingComisiones(false);
    }
  }, []);

  const handleGuardarComision = async () => {
    if (!editingComisionEmpresa) return;
    try {
      const pct = parseFloat(nuevaComisionValor);
      if (isNaN(pct) || pct < 0 || pct > 100) {
        toast.error('El porcentaje debe ser entre 0 y 100');
        return;
      }
      await pagoService.actualizarComisionEmpresa(editingComisionEmpresa.empresaId, pct);
      toast.success(`Comisión para ${editingComisionEmpresa.nombre} actualizada a ${pct}%`);
      setEditingComisionEmpresa(null);
      fetchMetricasComisiones();
    } catch (err) {
      console.error('Error al actualizar comisión:', err);
      toast.error('Error al actualizar comisión');
    }
  };

  const handleVincularMpEmpresa = async (empresaId) => {
    try {
      const res = await pagoService.obtenerUrlOAuth(empresaId);
      const data = res.data?.data || res.data;
      if (data?.configured && data?.url) {
        window.location.href = data.url;
      } else {
        setShowMpConfigModal(true);
      }
    } catch (err) {
      setShowMpConfigModal(true);
    }
  };

  const handleGuardarManualMpToken = async (empresaId) => {
    if (!mpManualToken.trim()) {
      toast.error('Ingresa un Access Token válido');
      return;
    }
    try {
      await pagoService.vincularMercadoPago(empresaId, { accessToken: mpManualToken.trim() });
      toast.success('Mercado Pago vinculado a la empresa correctamente');
      setShowMpConfigModal(false);
      setMpManualToken('');
      fetchData();
      if (isSuperAdmin) fetchMetricasComisiones();
    } catch (err) {
      toast.error('Error al vincular credenciales');
    }
  };

  const handleDesvincularMp = async (empresaId) => {
    if (!window.confirm('¿Seguro que deseas desvincular la cuenta de Mercado Pago?')) return;
    try {
      await pagoService.desvincularMercadoPago(empresaId);
      toast.success('Cuenta de Mercado Pago desvinculada');
      fetchData();
      if (isSuperAdmin) fetchMetricasComisiones();
    } catch (err) {
      toast.error('Error al desvincular cuenta');
    }
  };

  useEffect(() => {
    if (authLoading) return;
    const perfilId = Number(user?.perfil_id ?? user?.perfilId);
    if (!user || ![PROFILES.ADMINISTRADOR, PROFILES.EMPRESA, PROFILES.MOSTRADOR].includes(perfilId)) {
      navigate('/');
      return;
    }
    // Carga inicial de datos (fetching asíncrono estándar).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchData();
    if (perfilId === PROFILES.ADMINISTRADOR) {
      fetchMetricasComisiones();
    }
  }, [user, authLoading, navigate, fetchData, fetchMetricasComisiones]);

  const handleDeleteTrip = async (id, routeLabel) => {
    if (!canABM) {
      toast.error('No tenés permisos para eliminar viajes');
      return;
    }
    if (!window.confirm(`¿Estás seguro de eliminar el viaje ${routeLabel}?`)) return;
    try {
      await viajeService.eliminar(id);
      toast.success('Viaje eliminado con éxito');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se puede eliminar el viaje');
    }
  };

  const handleOpenRepeatSingle = (trip) => {
    if (!canABM) {
      toast.error('No tenés permisos para duplicar viajes');
      return;
    }
    setRepeatModal({
      isOpen: true,
      mode: 'single',
      trip,
      trips: [trip],
      targetDate: addDaysToISODate(trip.fechaViaje || selectedTripDate, 7),
      loading: false,
    });
  };

  const handleOpenRepeatAll = () => {
    if (!canABM) {
      toast.error('No tenés permisos para duplicar viajes');
      return;
    }
    if (viajesDelDia.length === 0) return;
    setRepeatModal({
      isOpen: true,
      mode: 'all',
      trip: null,
      trips: viajesDelDia,
      targetDate: addDaysToISODate(selectedTripDate, 7),
      loading: false,
    });
  };

  const handleConfirmRepeat = async () => {
    if (!canABM) {
      toast.error('No tenés permisos para duplicar viajes');
      return;
    }
    if (!repeatModal.targetDate) {
      toast.error('Seleccioná la fecha destino para los viajes');
      return;
    }
    setRepeatModal((prev) => ({ ...prev, loading: true }));
    try {
      let successCount = 0;
      let failCount = 0;

      for (const v of repeatModal.trips) {
        const vehiculoId = v.medioTransporte_id ?? v.medioTransporteId ?? v.MedioTransporte?.id;
        const choferId = v.usuarioEmpresa_id ?? v.usuarioEmpresaId ?? v.UsuarioEmpresa?.id;

        if (!vehiculoId || !choferId) {
          failCount++;
          continue;
        }

        try {
          await viajeService.crear({
            origenLocalidad: v.origenLocalidad,
            destinoLocalidad: v.destinoLocalidad,
            fechaViaje: repeatModal.targetDate,
            horarioSalida: v.horarioSalida?.substring(0, 5) || '',
            precio: parseFloat(v.precio),
            medioTransporte_id: parseInt(vehiculoId, 10),
            usuarioEmpresa_id: parseInt(choferId, 10),
          });
          successCount++;
        } catch {
          failCount++;
        }
      }

      if (successCount > 0) {
        toast.success(
          repeatModal.mode === 'single'
            ? `¡Viaje repetido con éxito para el ${repeatModal.targetDate}!`
            : `¡Se duplicaron ${successCount} viajes con éxito para el ${repeatModal.targetDate}!`
        );
        setSelectedTripDate(repeatModal.targetDate);
        fetchData();
        setRepeatModal({ isOpen: false, mode: 'single', trip: null, trips: [], targetDate: '', loading: false });
      } else {
        toast.error('No se pudo duplicar el viaje. Verificá los datos del chofer y vehículo.');
        setRepeatModal((prev) => ({ ...prev, loading: false }));
      }
    } catch {
      toast.error('Error al duplicar los viajes');
      setRepeatModal((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleCancelReserva = async (id) => {
    if (!canABM) {
      toast.error('No tenés permisos para cancelar reservas');
      return;
    }
    if (!window.confirm(`¿Estás seguro de cancelar la reserva #RES-${id}? Los cupos serán reintegrados al viaje.`)) return;
    try {
      await reservaService.cancelar(id);
      toast.success('Reserva cancelada y cupos reintegrados');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error al cancelar la reserva');
    }
  };

  const chartCommonOptions = {
    chart: { toolbar: { show: false }, fontFamily: 'Outfit, sans-serif' },
    dataLabels: { enabled: false },
    grid: { borderColor: 'var(--border-light)' },
    tooltip: { theme: 'dark' },
  };

  return (
    <div className="dashboard-page">
      <style>{`
        .dashboard-page { display: flex; min-height: 100vh; background: var(--background); color: var(--text-dark); }
        .dashboard-sidebar { width: 280px; border-right: 1px solid var(--border); display: flex; flex-direction: column; position: sticky; top: 0; height: 100vh; background: var(--glass); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); z-index: 100; }
        .dashboard-sidebar__brand { padding: var(--space-6) var(--space-5); margin-bottom: var(--space-2); display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); }
        .dashboard-sidebar__brand-text h3 { font-size: var(--text-2xl); font-weight: 900; color: var(--color-primary); letter-spacing: -1px; line-height: 1; }
        .dashboard-sidebar__brand-text p { font-size: 0.7rem; font-weight: 800; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; }
        .dashboard-sidebar__nav { flex: 1; overflow-y: auto; padding: 0 var(--space-3); }
        .dashboard-sidebar__item { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); padding: var(--space-3) var(--space-4); border-radius: var(--radius-3); background: transparent; color: var(--text-muted); border: none; font-weight: 700; font-size: var(--text-sm); font-family: var(--font-body); transition: background-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease; margin-bottom: var(--space-2); }
        .dashboard-sidebar__item-inner { display: flex; align-items: center; gap: var(--space-3); }
        .dashboard-sidebar__section { font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.04em; padding: var(--space-3) var(--space-4) var(--space-1); }
        .dashboard-filter-bar { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); padding: var(--space-3) var(--space-4); margin-bottom: var(--space-5); background: var(--color-surface); border: 1px solid var(--border); border-radius: var(--radius-3); color: var(--text-muted); }
        .dashboard-filter-bar__label { font-weight: 700; color: var(--color-text); font-size: var(--text-sm); }
        .dashboard-filter-bar__select { min-width: 220px; padding: 8px 12px; border: 1.5px solid var(--border); border-radius: var(--radius-2, 8px); background: var(--color-surface); color: var(--color-text); font-weight: 600; font-family: var(--font-body); cursor: pointer; }
        .dashboard-filter-bar__clear { display: inline-flex; align-items: center; gap: 4px; padding: 6px 10px; border: none; border-radius: 9999px; background: var(--surface-hover); color: var(--color-text); font-weight: 600; font-size: var(--text-sm); cursor: pointer; }
        .dashboard-filter-bar__hint { margin-left: auto; font-size: var(--text-sm); }
        .dashboard-chips { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-4); }
        .dashboard-link-btn { padding: 0; border: none; background: none; font: inherit; font-weight: 700; color: var(--color-primary); cursor: pointer; text-align: left; }
        .dashboard-link-btn:hover { text-decoration: underline; }
        .dashboard-card-head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); padding: var(--space-4); border-bottom: 1px solid var(--border); }
        .dashboard-card-head .dashboard-chart-card__title { margin: 0; }
        .dashboard-alerts { margin-bottom: var(--space-5); border-left: 4px solid var(--color-warning, #f59e0b); }
        .dashboard-alerts__list { list-style: none; margin: var(--space-2) 0 0; padding: 0; display: grid; gap: var(--space-2); }
        .dashboard-alerts__list li { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); flex-wrap: wrap; }
        .dashboard-sidebar__item:hover:not(.dashboard-sidebar__item--active) { background: var(--surface-hover); color: var(--color-text); }
        .dashboard-sidebar__item--active { background: var(--color-primary); color: #ffffff; box-shadow: var(--shadow-md); }
        .dashboard-sidebar__item--active .dashboard-sidebar__badge { background: rgba(255,255,255,0.25); color: #ffffff; }
        .dashboard-sidebar__badge { background: var(--surface-hover); color: var(--text-muted); padding: 2px 8px; border-radius: var(--radius-pill); font-size: 0.75rem; font-weight: 800; }
        .dashboard-sidebar__footer { margin-top: auto; padding: var(--space-5) var(--space-3); border-top: 1px solid var(--border-light); }
        .dashboard-main { flex: 1; padding: var(--space-8) var(--space-10); overflow-y: auto; min-width: 0; }
        .dashboard-mobile-topbar { display: none; align-items: center; justify-content: space-between; margin-bottom: var(--space-5); padding-bottom: var(--space-3); border-bottom: 1px solid var(--border); }
        .dashboard-active-tab-badge { background: var(--color-primary); color: #ffffff; padding: 6px 14px; border-radius: var(--radius-pill); font-size: 0.75rem; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase; }
        .dashboard-header { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-5); margin-bottom: var(--space-8); flex-wrap: wrap; }
        .dashboard-title { font-size: clamp(1.75rem, 4vw, 2.5rem); font-weight: 900; color: var(--color-text); letter-spacing: -1px; text-transform: capitalize; }
        .dashboard-role-badge { display: inline-flex; align-items: center; gap: var(--space-2); background: var(--surface-hover); color: var(--text-muted); padding: 4px 12px; border-radius: var(--radius-pill); font-size: var(--text-xs); font-weight: 800; margin-top: var(--space-2); }
        .dashboard-actions { display: flex; gap: var(--space-3); flex-wrap: wrap; }
        .dashboard-tab { display: flex; flex-direction: column; gap: var(--space-6); }

        .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--space-5); }
        .dashboard-stat { display: flex; align-items: center; gap: var(--space-4); }
        .dashboard-stat__icon { width: 52px; height: 52px; border-radius: var(--radius-3); background: var(--primary-light); color: var(--color-primary); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .dashboard-stat--success .dashboard-stat__icon { background: var(--success-bg); color: var(--success); }
        .dashboard-stat--accent .dashboard-stat__icon { background: var(--accent-bg); color: var(--accent); }
        .dashboard-stat--primary .dashboard-stat__icon { background: var(--primary-light); color: var(--color-primary-dark); }
        .dashboard-stat__label { font-size: var(--text-xs); font-weight: 800; text-transform: uppercase; color: var(--text-muted); margin-bottom: 2px; }
        .dashboard-stat__value { font-size: var(--text-2xl); font-weight: 900; color: var(--color-text); font-family: var(--font-heading); letter-spacing: -0.5px; line-height: 1.2; }

        .chart-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: var(--space-5); }
        .dashboard-chart-card { display: flex; flex-direction: column; gap: var(--space-3); }
        .dashboard-chart-card__title { font-size: var(--text-lg); font-weight: 800; color: var(--color-text); }

        .table-card { overflow: hidden; }
        .dashboard-table { width: 100%; min-width: 640px; border-collapse: collapse; }
        .dashboard-table caption { text-align: left; font-size: var(--text-xs); font-weight: 800; text-transform: uppercase; color: var(--text-muted); padding: var(--space-4) var(--space-5); }
        .dashboard-table th { padding: var(--space-4) var(--space-5); text-align: left; font-size: var(--text-xs); font-weight: 800; text-transform: uppercase; color: var(--text-muted); background: var(--surface-hover); border-bottom: 1px solid var(--border); white-space: nowrap; }
        .dashboard-table td { padding: var(--space-4) var(--space-5); border-bottom: 1px solid var(--border-light); vertical-align: middle; }
        .dashboard-table tbody tr { transition: background-color 0.15s ease; }
        .dashboard-table tbody tr:hover { background: var(--surface-hover); }
        .dashboard-table tbody tr:last-child td { border-bottom: none; }
        .dashboard-table__title { font-weight: 800; color: var(--color-text); line-height: 1.3; margin-bottom: 2px; }
        .dashboard-table__text { font-size: var(--text-sm); color: var(--text-muted); font-weight: 600; }
        .dashboard-actions-cell { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; }

        .dashboard-view-mode-tabs { display: flex; align-items: center; gap: var(--space-2); margin-bottom: var(--space-4); }
        .dashboard-view-mode-tab { display: inline-flex; align-items: center; gap: 8px; padding: 8px 18px; border-radius: 9999px; border: 1.5px solid var(--border); background: var(--color-surface); font-size: 0.88rem; font-weight: 700; color: var(--text-muted); cursor: pointer; transition: all 0.2s ease; }
        .dashboard-view-mode-tab:hover:not(.dashboard-view-mode-tab--active) { border-color: var(--color-primary); color: var(--color-primary); background: var(--surface-hover); }
        .dashboard-view-mode-tab--active { background: var(--color-primary); border-color: var(--color-primary); color: #ffffff; box-shadow: 0 4px 14px -2px rgba(37, 99, 235, 0.35); }
        .dashboard-view-mode-tab__count { font-size: 0.75rem; font-weight: 800; padding: 2px 8px; border-radius: 9999px; background: rgba(0, 0, 0, 0.08); }
        .dashboard-view-mode-tab--active .dashboard-view-mode-tab__count { background: rgba(255, 255, 255, 0.25); color: #ffffff; }

        .dashboard-week-nav-container { display: flex; flex-direction: column; width: 100%; border-bottom: 1px solid var(--border); background: var(--color-surface); }
        .dashboard-week-nav-header { display: flex; align-items: center; justify-content: space-between; padding: 14px 20px 10px; flex-wrap: wrap; gap: 12px; border-bottom: 1px solid var(--border-light, #f1f5f9); }
        .dashboard-week-nav-title-wrap { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
        .dashboard-week-nav-title { display: flex; align-items: center; gap: 6px; font-size: 0.95rem; font-weight: 800; color: var(--color-text); }
        .dashboard-week-nav-title-icon { color: var(--color-primary); }
        .dashboard-week-nav-subtitle { font-size: 0.78rem; font-weight: 600; color: var(--text-muted); background: var(--surface-hover); padding: 3px 8px; border-radius: 6px; }
        .dashboard-week-nav-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .dashboard-week-nav-ctrl-btn { display: inline-flex; align-items: center; gap: 4px; padding: 6px 12px; border-radius: var(--radius-2); border: 1.5px solid var(--border); background: var(--color-surface); color: var(--color-text); font-size: 0.8rem; font-weight: 700; cursor: pointer; transition: all 0.15s ease; }
        .dashboard-week-nav-ctrl-btn:hover { border-color: var(--color-primary); color: var(--color-primary); background: var(--surface-hover); }
        .dashboard-week-nav-ctrl-btn--today { background: var(--surface-hover); font-weight: 800; }
        .dashboard-week-nav-ctrl-btn--today-active { border-color: var(--color-primary); color: var(--color-primary); background: var(--primary-light); }
        .dashboard-week-nav-picker { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: var(--radius-2); border: 1.5px solid var(--border); background: var(--color-surface); font-size: 0.8rem; font-weight: 600; color: var(--text-muted); transition: border-color 0.2s ease; cursor: pointer; }
        .dashboard-week-nav-picker:focus-within { border-color: var(--color-primary); box-shadow: 0 0 0 2px var(--primary-light); }
        .dashboard-week-nav-picker__icon { color: var(--color-primary); }
        .dashboard-week-nav-picker__label { font-size: 0.78rem; font-weight: 700; color: var(--text-muted); }
        .dashboard-week-nav-picker__input { border: none; background: transparent; font-size: 0.8rem; font-weight: 700; color: var(--color-text); font-family: inherit; cursor: pointer; outline: none; }

        .dashboard-week-nav { display: flex; gap: var(--space-3); padding: 12px 20px 16px; overflow-x: auto; -webkit-overflow-scrolling: touch; scroll-behavior: smooth; }
        .dashboard-week-nav::-webkit-scrollbar { height: 6px; }
        .dashboard-week-nav::-webkit-scrollbar-track { background: transparent; }
        .dashboard-week-nav::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 9999px; }
        .dashboard-week-nav__btn { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 68px; padding: 10px 8px 8px; border-radius: var(--radius-3); border: 1.5px solid var(--border); background: var(--color-surface); color: var(--color-text); cursor: pointer; font-family: var(--font-heading); transition: all 0.2s ease; box-shadow: var(--shadow-xs); flex-shrink: 0; }
        .dashboard-week-nav__btn:hover:not(.dashboard-week-nav__btn--active) { border-color: var(--color-primary); background: var(--surface-hover); transform: translateY(-2px); box-shadow: var(--shadow-sm); }
        .dashboard-week-nav__btn:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
        .dashboard-week-nav__btn--active { background: var(--color-primary); border-color: var(--color-primary); color: #ffffff; box-shadow: 0 8px 16px -4px rgba(37, 99, 235, 0.3); }
        .dashboard-week-nav__btn--today:not(.dashboard-week-nav__btn--active) { border-color: var(--color-primary); color: var(--color-primary); background: var(--primary-light); }
        .dashboard-week-nav__btn--has-trips:not(.dashboard-week-nav__btn--active) { border-color: #93c5fd; background: #f0f7ff; }
        .dashboard-week-nav__label { font-size: 0.75rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; }
        .dashboard-week-nav__number { font-size: var(--text-xl); font-weight: 900; line-height: 1; margin: 2px 0 1px; }
        .dashboard-week-nav__month { font-size: 0.65rem; font-weight: 800; text-transform: uppercase; color: var(--text-muted); letter-spacing: 0.5px; }
        .dashboard-week-nav__btn--active .dashboard-week-nav__month { color: rgba(255, 255, 255, 0.85); }
        .dashboard-week-nav__today { font-size: 0.65rem; font-weight: 800; margin-top: 2px; }
        .dashboard-week-nav__badge { margin-top: 4px; font-size: 0.62rem; font-weight: 800; padding: 2px 6px; border-radius: 9999px; background: #e0e7ff; color: #3730a3; white-space: nowrap; line-height: 1.2; }
        .dashboard-week-nav__badge--active { background: rgba(255, 255, 255, 0.25); color: #ffffff; }

        .dashboard-icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: var(--radius-2); background: var(--surface-hover); color: var(--color-primary); border: none; cursor: pointer; transition: background-color 0.2s ease, color 0.2s ease, transform 0.15s ease; }
        .dashboard-icon-btn:hover { background: var(--color-border); color: var(--color-primary-dark); }
        .dashboard-icon-btn:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
        .dashboard-icon-btn--danger { color: var(--color-error); }
        .dashboard-icon-btn--danger:hover { background: var(--error-bg); color: #b91c1c; }

        .dashboard-modal-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); backdrop-filter: blur(8px); display: flex; justify-content: center; align-items: center; z-index: 3000; padding: var(--space-5); }
        .dashboard-modal-card { width: 100%; max-width: 700px; max-height: 90vh; overflow: hidden; display: flex; flex-direction: column; border-radius: 20px; box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.05); background: var(--color-surface, #ffffff); }
        .dashboard-modal-card--wide { max-width: 850px; }
        .dashboard-modal-card--sm { max-width: 520px; }
        .dashboard-modal-header { padding: 24px 28px 20px; border-bottom: 1px solid var(--border-light, #e2e8f0); display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-4); background: var(--color-surface, #ffffff); }
        .dashboard-modal-title { font-size: var(--text-2xl); font-weight: 900; color: var(--color-text); line-height: 1.25; }
        .dashboard-modal-subtitle { font-size: var(--text-sm); color: var(--text-muted); margin-top: 6px; line-height: 1.4; }
        .dashboard-modal-close { flex-shrink: 0; }
        .dashboard-modal-body { padding: 24px 28px 28px; overflow-y: auto; }
        .dashboard-modal-form { display: flex; flex-direction: column; gap: var(--space-5); padding: 24px 28px 28px; overflow-y: auto; max-height: calc(90vh - 80px); }
        .dashboard-modal-actions { display: flex; justify-content: flex-end; gap: var(--space-3); flex-wrap: wrap; margin-top: var(--space-3); }
        .dashboard-modal-actions--split { justify-content: space-between; }

        .dashboard-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--space-4); }
        .dashboard-form-grid-full { grid-column: 1 / -1; }

        .dashboard-select-field { display: flex; flex-direction: column; gap: var(--space-2); }
        .dashboard-select-field__label { font-size: var(--text-sm); font-weight: 600; color: var(--color-text); }
        .dashboard-select-field__required { color: var(--color-error); margin-left: 2px; }
        .dashboard-select-field__wrapper { position: relative; display: flex; align-items: center; width: 100%; background: var(--color-surface); border: 1.5px solid var(--color-border); border-radius: var(--radius-3); padding: 0 14px; min-height: 56px; transition: border-color 0.2s ease, box-shadow 0.2s ease; }
        .dashboard-select-field__wrapper:focus-within { border-color: var(--color-primary); box-shadow: var(--shadow-focus); }
        .dashboard-select-field__input { flex: 1; min-width: 0; border: none; background: transparent; font-size: var(--text-base); color: var(--color-text); font-weight: 600; outline: none; padding: 12px 0; cursor: pointer; }
        .dashboard-select-field__input option { color: var(--color-text); }

        .dashboard-passenger-list { display: flex; flex-direction: column; gap: var(--space-3); }
        .dashboard-passenger-item { display: flex; justify-content: space-between; align-items: center; gap: var(--space-4); flex-wrap: wrap; }
        .dashboard-passenger-main { display: flex; align-items: center; gap: var(--space-3); }
        .dashboard-passenger-avatar { width: 36px; height: 36px; border-radius: 50%; background: var(--color-primary); color: #ffffff; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: var(--text-sm); }
        .dashboard-passenger-name { font-weight: 800; color: var(--color-text); }
        .dashboard-passenger-meta { font-size: var(--text-sm); color: var(--text-muted); font-weight: 600; }
        .dashboard-passenger-stops { display: flex; flex-direction: column; gap: 2px; font-size: var(--text-sm); color: var(--text-muted); font-weight: 600; text-align: right; }

        .dashboard-reservation-detail { display: flex; flex-direction: column; gap: var(--space-5); }
        .dashboard-reservation-route { display: flex; flex-direction: column; gap: var(--space-4); }
        .dashboard-reservation-route-header { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
        .dashboard-reservation-route-title { display: flex; align-items: center; gap: var(--space-2); font-size: var(--text-xl); font-weight: 900; color: var(--color-text); }
        .dashboard-reservation-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--space-4); }
        .dashboard-detail-label { display: block; font-size: var(--text-xs); font-weight: 800; text-transform: uppercase; color: var(--text-muted); margin-bottom: var(--space-1); }
        .dashboard-detail-price { color: var(--color-success); }
        .dashboard-detail-section-title { font-size: var(--text-base); font-weight: 800; text-transform: uppercase; color: var(--text-muted); letter-spacing: 0.5px; }
        .dashboard-detail-sublabel { display: block; font-size: var(--text-sm); color: var(--text-muted); margin-top: 2px; }

        .dashboard-company-header { display: flex; align-items: center; gap: var(--space-4); margin-bottom: var(--space-6); }
        .dashboard-company-logo { width: 64px; height: 64px; border-radius: var(--radius-3); background: var(--primary-light); color: var(--color-primary); display: flex; align-items: center; justify-content: center; }
        .dashboard-company-name { font-size: var(--text-2xl); font-weight: 900; color: var(--color-text); }
        .dashboard-company-meta { font-size: var(--text-sm); color: var(--text-muted); font-weight: 700; }
        .dashboard-company-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--space-4); }
        .dashboard-company-item { display: flex; align-items: flex-start; gap: var(--space-3); padding: var(--space-4); background: var(--surface-hover); border-radius: var(--radius-3); }
        .dashboard-company-item svg { color: var(--color-primary); flex-shrink: 0; margin-top: 2px; }
        .dashboard-company-item span { display: block; font-size: var(--text-xs); font-weight: 800; text-transform: uppercase; color: var(--text-muted); margin-bottom: 2px; }
        .dashboard-company-item b { font-size: var(--text-base); color: var(--color-text); font-weight: 800; }

        .skeleton-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--space-5); margin-bottom: var(--space-8); }

        @media (max-width: 960px) {
          .dashboard-main { padding: var(--space-5) var(--space-4); }
          .dashboard-header { flex-direction: column; align-items: flex-start; }
          .dashboard-actions { width: 100%; }
          .dashboard-actions .vv-button { flex: 1 1 auto; }
          .chart-row { grid-template-columns: 1fr; }
          .dashboard-reservation-grid { grid-template-columns: 1fr; }
          .dashboard-passenger-stops { text-align: left; }
        }

        @media (max-width: 768px) {
          .dashboard-sidebar { position: fixed; top: 0; left: -300px; width: 280px; height: 100vh; z-index: 10000; background: var(--color-surface); box-shadow: 10px 0 25px rgba(0,0,0,0.15); transition: left 0.3s cubic-bezier(0.16,1,0.3,1); }
          .dashboard-sidebar.open { left: 0; }
          .dashboard-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.5); backdrop-filter: blur(4px); z-index: 9999; }
          .dashboard-mobile-topbar { display: flex; }
          .dashboard-main { width: 100%; overflow-x: hidden; }
          .dashboard-actions { flex-direction: column; }
          .dashboard-actions .vv-button { width: 100%; justify-content: center; }
          .dashboard-modal-card { max-width: 95%; }
          .dashboard-modal-form { padding: var(--space-5) var(--space-4); }
          .dashboard-form-grid { grid-template-columns: 1fr; }
          .dashboard-modal-actions { flex-direction: column-reverse; }
          .dashboard-modal-actions .vv-button { width: 100%; justify-content: center; }
          .dashboard-modal-actions--split { flex-direction: column-reverse; gap: var(--space-3); }
        }
      `}</style>

      {mobileSidebarOpen && (
        <div className="dashboard-backdrop" onClick={() => setMobileSidebarOpen(false)} aria-hidden="true" />
      )}

      <aside className={`dashboard-sidebar ${mobileSidebarOpen ? 'open' : ''}`}>
        <div className="dashboard-sidebar__brand">
          <div className="dashboard-sidebar__brand-text">
            <h3>{isSuperAdmin ? 'V&V SUPER ADMIN' : 'V&V ADMIN'}</h3>
            <p>{isSuperAdmin ? 'Control global del sistema' : 'Sistema de Gestión'}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            ariaLabel="Cerrar menú"
            onClick={() => setMobileSidebarOpen(false)}
            className="mobile-only dashboard-sidebar__close"
          >
            <X size={20} />
          </Button>
        </div>
        <div className="dashboard-sidebar__nav">
          <SidebarItem id="resumen" icon={LayoutDashboard} label="Resumen" active={activeTab === 'resumen'} onClick={() => { setActiveTab('resumen'); setMobileSidebarOpen(false); }} />
          {isSuperAdmin ? (
            <>
              <SidebarItem id="estadisticas" icon={TrendingUp} label="Estadísticas" active={activeTab === 'estadisticas'} onClick={() => { setActiveTab('estadisticas'); setMobileSidebarOpen(false); fetchMetricasComisiones(); }} />
              <SidebarSection label="Operación" />
              <SidebarItem id="viajes" icon={Bus} label="Viajes" badgeCount={viajesVista.length} active={activeTab === 'viajes'} onClick={() => { setActiveTab('viajes'); setMobileSidebarOpen(false); }} />
              <SidebarItem id="reservas" icon={BookmarkCheck} label="Reservas" badgeCount={reservasVista.length} active={activeTab === 'reservas'} onClick={() => { setActiveTab('reservas'); setMobileSidebarOpen(false); }} />
              <SidebarItem id="pagos" icon={CreditCard} label="Pagos" active={activeTab === 'pagos'} onClick={() => { setActiveTab('pagos'); setMobileSidebarOpen(false); }} />
              <SidebarSection label="Administración" />
              <SidebarItem id="empresas" icon={Building2} label="Empresas" badgeCount={empresas.length} active={activeTab === 'empresas'} onClick={() => { setActiveTab('empresas'); setMobileSidebarOpen(false); }} />
              <SidebarItem id="usuarios" icon={Users} label="Usuarios" badgeCount={usuariosVista.length} active={activeTab === 'usuarios'} onClick={() => { setActiveTab('usuarios'); setMobileSidebarOpen(false); }} />
              <SidebarItem id="comisiones" icon={DollarSign} label="Ganancias y comisiones" active={activeTab === 'comisiones'} onClick={() => { setActiveTab('comisiones'); setMobileSidebarOpen(false); fetchMetricasComisiones(); }} />
            </>
          ) : (
            <>
              <SidebarItem id="viajes" icon={Bus} label="Viajes" badgeCount={viajes.length} active={activeTab === 'viajes'} onClick={() => { setActiveTab('viajes'); setMobileSidebarOpen(false); }} />
              <SidebarItem id="reservas" icon={BookmarkCheck} label="Reservas" badgeCount={reservas.length} active={activeTab === 'reservas'} onClick={() => { setActiveTab('reservas'); setMobileSidebarOpen(false); }} />
              {isOwner && <SidebarItem id="pagos" icon={CreditCard} label="Pagos" active={activeTab === 'pagos'} onClick={() => { setActiveTab('pagos'); setMobileSidebarOpen(false); }} />}
              <SidebarItem id="flota" icon={Truck} label="Mi Flota" badgeCount={vehiculos.length} active={activeTab === 'flota'} onClick={() => { setActiveTab('flota'); setMobileSidebarOpen(false); }} />
              <SidebarItem id="choferes" icon={Users} label="Personal" badgeCount={empleados.length} active={activeTab === 'choferes'} onClick={() => { setActiveTab('choferes'); setMobileSidebarOpen(false); }} />
              {isOwner && <SidebarItem id="estadisticas" icon={TrendingUp} label="Estadísticas" active={activeTab === 'estadisticas'} onClick={() => { setActiveTab('estadisticas'); setMobileSidebarOpen(false); }} />}
            </>
          )}
        </div>
        <div className="dashboard-sidebar__footer">
          {!isSuperAdmin && <SidebarItem id="mi-empresa" icon={Building2} label="Mi Empresa" active={activeTab === 'mi-empresa'} onClick={() => { setActiveTab('mi-empresa'); setMobileSidebarOpen(false); }} />}
          {isOwner && <SidebarItem id="configuracion" icon={Settings} label="Configuración" active={activeTab === 'configuracion'} onClick={() => { setActiveTab('configuracion'); setMobileSidebarOpen(false); }} />}

          <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '12px', paddingTop: '10px' }}>
            <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', padding: '0 12px 6px' }}>
              Navegación
            </div>
            <SidebarItem icon={Home} label="Ir al Inicio" onClick={() => { setMobileSidebarOpen(false); navigate('/'); }} />
            <SidebarItem icon={UserRound} label="Mi Perfil" onClick={() => { setMobileSidebarOpen(false); navigate('/perfil'); }} />
            <SidebarItem icon={LogOut} label="Cerrar Sesión" onClick={() => { setMobileSidebarOpen(false); logout(); toast.success('Sesión cerrada'); navigate('/'); }} />
          </div>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div className="animate-fade-in">
            <h1 className="dashboard-title">{
              {
                resumen: 'Panel de Control',
                empresas: 'Empresas Registradas',
                comisiones: 'Ganancias y Comisiones',
                pagos: 'Pagos y Cobros',
                usuarios: 'Usuarios del Sistema',
                viajes: isSuperAdmin ? 'Viajes' : 'Gestión de Viajes',
                reservas: isSuperAdmin ? 'Reservas' : 'Control de Reservas',
                flota: 'Flota de Vehículos',
                choferes: 'Personal y Choferes',
                estadisticas: isSuperAdmin ? 'Estadísticas' : 'Estadísticas Globales',
                'mi-empresa': 'Mi Empresa',
                configuracion: 'Configuración de la Empresa',
              }[activeTab] || activeTab
            }</h1>
            <div className="dashboard-role-badge">
              <ShieldCheck size={14} aria-hidden="true" />
              <span>{isSuperAdmin ? 'Super Administrador' : isOwner ? 'Dueño de Empresa' : 'Operador Mostrador'}</span>
            </div>
          </div>
          {isSuperAdmin ? (
            <div className="dashboard-actions animate-fade-in">
              <Button onClick={() => setShowCompanyModal(true)}>
                <Plus size={20} /> Nueva Empresa
              </Button>
            </div>
          ) : (
            <div className="dashboard-actions animate-fade-in">
              {canABM && (
                <>
                  <Button onClick={() => setShowTripModal(true)}>
                    <Plus size={20} /> Nuevo Viaje
                  </Button>
                  <Button variant="secondary" onClick={() => setShowVehicleModal(true)}>
                    <Truck size={20} /> Nueva Unidad
                  </Button>
                </>
              )}
              {isOwner && (
                <Button variant="primary" onClick={() => setShowEmployeeModal(true)}>
                  <UserPlus size={20} /> Contratar
                </Button>
              )}
            </div>
          )}
        </header>

        {isSuperAdmin && ['resumen', 'estadisticas', 'viajes', 'reservas', 'pagos', 'usuarios', 'comisiones'].includes(activeTab) && (
          <div className="dashboard-filter-bar animate-fade-in">
            <Building2 size={18} aria-hidden="true" />
            <label htmlFor="filtro-empresa" className="dashboard-filter-bar__label">Empresa</label>
            <select
              id="filtro-empresa"
              className="dashboard-filter-bar__select"
              value={empresaFiltro}
              onChange={(e) => setEmpresaFiltro(e.target.value)}
            >
              <option value="">Todas las empresas</option>
              {empresas.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.nombre}</option>
              ))}
            </select>
            {filtraEmpresa && (
              <button type="button" className="dashboard-filter-bar__clear" onClick={() => setEmpresaFiltro('')}>
                <X size={14} aria-hidden="true" /> Quitar filtro
              </button>
            )}
            <span className="dashboard-filter-bar__hint">
              {filtraEmpresa ? `Mostrando solo ${empresaFiltroNombre}` : 'Mostrando todas las empresas'}
            </span>
          </div>
        )}

        {loading ? (
          <div className="animate-fade-in">
            <div className="skeleton-grid">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
            <div className="chart-row">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'resumen' && (
              <div className="animate-fade-in dashboard-tab">
                <div className="stats-grid">
                  <StatCard icon={Calendar} label="Viajes hoy" value={viajesHoy.length} variant="accent" />
                  <StatCard icon={BookmarkCheck} label="Reservas activas" value={reservasActivas.length} variant="primary" />
                  <StatCard icon={UserCheck} label="Pasajeros" value={totalPasajeros.toLocaleString('es-AR')} variant="success" />
                  <StatCard icon={CreditCard} label="Pagos pendientes" value={reservasSinPago.length} />
                </div>

                {(reservasSinPago.length > 0 || empresasSinMp.length > 0) && (
                  <Card className="dashboard-alerts">
                    <h3 className="dashboard-chart-card__title">Para atender</h3>
                    <ul className="dashboard-alerts__list">
                      {reservasSinPago.length > 0 && (
                        <li>
                          <span><b>{reservasSinPago.length}</b> {reservasSinPago.length === 1 ? 'reserva de un viaje próximo sin pagar' : 'reservas de viajes próximos sin pagar'}</span>
                          <button type="button" className="dashboard-link-btn" onClick={() => setActiveTab('reservas')}>Ver reservas</button>
                        </li>
                      )}
                      {empresasSinMp.length > 0 && (
                        <li>
                          <span><b>{empresasSinMp.length}</b> {empresasSinMp.length === 1 ? 'empresa sin Mercado Pago vinculado' : 'empresas sin Mercado Pago vinculado'}: {empresasSinMp.map((e) => e.nombre).join(', ')}</span>
                          <button type="button" className="dashboard-link-btn" onClick={() => { setActiveTab('comisiones'); fetchMetricasComisiones(); }}>Ver empresas</button>
                        </li>
                      )}
                    </ul>
                  </Card>
                )}

                <div className="chart-row">
                  <Card className="table-card" padded={false}>
                    <div className="dashboard-card-head">
                      <h3 className="dashboard-chart-card__title">Próximas salidas</h3>
                      <button type="button" className="dashboard-link-btn" onClick={() => setActiveTab('viajes')}>Ver viajes</button>
                    </div>
                    {proximosViajes.length === 0 ? (
                      <div style={{ padding: 'var(--space-4)' }} className="dashboard-table__text">No hay viajes programados.</div>
                    ) : (
                      <DashboardTable headers={isSuperAdmin ? ['Salida', 'Ruta', 'Empresa', 'Lugares'] : ['Salida', 'Ruta', 'Unidad', 'Lugares']} caption="Próximas salidas">
                        {proximosViajes.map((v) => (
                          <tr key={v.id}>
                            <td>
                              <div className="dashboard-table__title">{formatTime(v.horarioSalida)} hs</div>
                              <div className="dashboard-table__text">{fechaDe(v) === hoyIso ? 'Hoy' : fechaDe(v)}</div>
                            </td>
                            <td><div className="dashboard-table__title">{v.origenLocalidad} → {v.destinoLocalidad}</div></td>
                            <td><div className="dashboard-table__text">{isSuperAdmin ? (v.MedioTransporte?.Empresa?.nombre || 'Sin empresa') : (v.MedioTransporte?.nombre || 'Sin unidad')}</div></td>
                            <td><Badge variant="primary">{v.cantPasajeros ?? 0} libres</Badge></td>
                          </tr>
                        ))}
                      </DashboardTable>
                    )}
                  </Card>
                  <Card className="table-card" padded={false}>
                    <div className="dashboard-card-head">
                      <h3 className="dashboard-chart-card__title">Últimas reservas</h3>
                      <button type="button" className="dashboard-link-btn" onClick={() => setActiveTab('reservas')}>Ver reservas</button>
                    </div>
                    {ultimasReservas.length === 0 ? (
                      <div style={{ padding: 'var(--space-4)' }} className="dashboard-table__text">Todavía no hay reservas.</div>
                    ) : (
                      <DashboardTable headers={['Reserva', 'Cliente', 'Estado']} caption="Últimas reservas">
                        {ultimasReservas.map((r) => (
                          <tr key={r.id}>
                            <td>
                              <div className="dashboard-table__title">#{r.id} · {r.Viaje?.origenLocalidad} → {r.Viaje?.destinoLocalidad}</div>
                              <div className="dashboard-table__text">{fechaDe(r.Viaje)} · {formatTime(r.Viaje?.horarioSalida)} hs · {pasajerosDeReserva(r)} pax</div>
                            </td>
                            <td><div className="dashboard-table__text">{r.Usuario ? `${r.Usuario.nombre} ${r.Usuario.apellido}` : 'Cliente sin datos'}</div></td>
                            <td>
                              <Badge variant={r.pagado ? 'success' : 'warning'}>{r.pagado ? 'Pagada' : 'Pendiente'}</Badge>
                            </td>
                          </tr>
                        ))}
                      </DashboardTable>
                    )}
                  </Card>
                </div>
              </div>
            )}

            {activeTab === 'viajes' && (
              <div className="animate-fade-in dashboard-tab">
                <div className="dashboard-view-mode-tabs">
                  <button
                    type="button"
                    className={`dashboard-view-mode-tab ${tripViewMode === 'dia' ? 'dashboard-view-mode-tab--active' : ''}`}
                    onClick={() => setTripViewMode('dia')}
                  >
                    <Calendar size={16} />
                    <span>Vista Diaria</span>
                  </button>
                  <button
                    type="button"
                    className={`dashboard-view-mode-tab ${tripViewMode === 'todos' ? 'dashboard-view-mode-tab--active' : ''}`}
                    onClick={() => setTripViewMode('todos')}
                  >
                    <Bus size={16} />
                    <span>Todos los Viajes</span>
                    <span className="dashboard-view-mode-tab__count">{viajesVista.length}</span>
                  </button>
                </div>

                <Card className="table-card" padded={false}>
                  {tripViewMode === 'dia' && (
                    <WeekDayNav
                      selected={selectedTripDate}
                      onSelect={(date) => {
                        setSelectedTripDate(date);
                        setTripViewMode('dia');
                      }}
                      tripCounts={tripCountByDate}
                    />
                  )}

                  {tripViewMode === 'dia' && viajesDelDia.length > 0 && canABM && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', borderBottom: '1px solid var(--border)', background: '#f8fafc', flexWrap: 'wrap', gap: '10px' }}>
                      <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                        📅 {viajesDelDia.length} {viajesDelDia.length === 1 ? 'viaje programado' : 'viajes programados'} para el {selectedTripDate}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleOpenRepeatAll}
                          ariaLabel="Repetir viajes del día para la próxima semana"
                        >
                          <Repeat size={16} /> Repetir día para la próxima semana
                        </Button>
                      </div>
                    </div>
                  )}

                  {tripViewMode === 'todos' && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid var(--border)', background: '#f8fafc', flexWrap: 'wrap', gap: '10px' }}>
                      <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                        🚍 Total de {viajesVista.length} {viajesVista.length === 1 ? 'viaje registrado' : 'viajes registrados'}{isSuperAdmin ? (filtraEmpresa ? ` en ${empresaFiltroNombre}` : ' en todas las empresas') : ' en la empresa'}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--color-primary)', fontWeight: 600 }}>
                        Ordenados cronológicamente por fecha y horario
                      </div>
                    </div>
                  )}

                  {displayedViajes.length === 0 ? (
                    <div style={{ padding: 'var(--space-5)' }}>
                      <EmptyState
                        icon={Bus}
                        title={tripViewMode === 'dia' ? "No hay viajes para este día" : "No hay viajes registrados"}
                        description={
                          tripViewMode === 'dia'
                            ? (canABM ? "Seleccioná otra fecha arriba o creá un nuevo viaje desde el botón superior." : "No se registraron viajes para esta fecha.")
                            : (canABM ? "Aún no registraste ningún viaje. Creá tu primer viaje desde el botón superior." : "No se registraron viajes en la empresa.")
                        }
                        action={canABM ? { label: 'Nuevo viaje', onClick: () => setShowTripModal(true) } : undefined}
                      />
                    </div>
                  ) : (
                    <DashboardTable
                      headers={isSuperAdmin ? ['Ruta', 'Fecha y hora', 'Empresa', 'Unidad / Chofer', 'Pasajeros', 'Acciones'] : ['Ruta', 'Fecha y hora', 'Unidad / Chofer', 'Pasajeros', 'Acciones']}
                      caption={tripViewMode === 'dia' ? `Viajes del día ${selectedTripDate}` : 'Todos los viajes de la empresa'}
                    >
                      {displayedViajes.map((v) => {
                        const vehicle = v.MedioTransporte || v.medioTransporte || vehiculos.find((ve) => String(ve.id) === String(v.medioTransporte_id ?? v.medioTransporteId));
                        const tripUeId = v.usuarioEmpresa_id ?? v.usuarioEmpresaId ?? v.UsuarioEmpresa?.id ?? v.usuarioEmpresa?.id;
                        const driver =
                          v.UsuarioEmpresa?.Usuario ||
                          v.usuarioEmpresa?.usuario ||
                          v.UsuarioEmpresa ||
                          v.usuarioEmpresa ||
                          choferes.find((c) => String(getChoferId(c)) === String(tripUeId)) ||
                          empleados.find((e) => String(getChoferId(e)) === String(tripUeId) || String(e.id) === String(tripUeId));
                        const passengerCount = v.cantPasajeros ?? v.Pasajeros?.length ?? 0;
                        return (
                          <tr key={v.id}>
                            <td>
                              <div className="dashboard-table__title">
                                {v.origenLocalidad} → {v.destinoLocalidad}
                              </div>
                              <div className="dashboard-table__text">{formatCurrency(v.precio)}</div>
                            </td>
                            <td>
                              <div className="dashboard-table__title">{formatTime(v.horarioSalida)} hs</div>
                              <div className="dashboard-table__text">{v.fechaViaje}</div>
                            </td>
                            {isSuperAdmin && (
                              <td>
                                <div className="dashboard-table__title">{v.MedioTransporte?.Empresa?.nombre || 'Sin empresa'}</div>
                              </td>
                            )}
                            <td>
                              <div className="dashboard-table__title">{vehicle?.nombre || 'Sin unidad'}</div>
                              <div className="dashboard-table__text">{getFullName(driver) || 'Sin chofer'}</div>
                            </td>
                            <td>
                              <Badge variant="primary">
                                {passengerCount} pasajero{passengerCount !== 1 ? 's' : ''}
                              </Badge>
                            </td>
                            <td>
                              <div className="dashboard-actions-cell">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedTrip(v);
                                    setShowPassengersModal(true);
                                    reservaService.obtenerPasajerosPorViaje(v.id).then((r) => setPassengers(r.data?.data || []));
                                  }}
                                  ariaLabel="Ver pasajeros"
                                >
                                  <Users size={16} /> Pasajeros
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setRecorridoViaje(v)}
                                  ariaLabel="Ver recorrido en el mapa"
                                >
                                  <MapPin size={16} /> Recorrido
                                </Button>
                                {canABM && (
                                  <>
                                    <IconButton
                                      icon={Copy}
                                      label="Repetir viaje para la próxima semana"
                                      onClick={() => handleOpenRepeatSingle(v)}
                                    />
                                    <IconButton
                                      icon={Edit}
                                      label="Editar viaje"
                                      onClick={() => {
                                        setEditingTrip({
                                          id: v.id,
                                          origenLocalidad: v.origenLocalidad,
                                          destinoLocalidad: v.destinoLocalidad,
                                          fechaViaje: v.fechaViaje,
                                          horarioSalida: v.horarioSalida?.substring(0, 5) || '',
                                          precio: v.precio,
                                          medioTransporte_id: v.medioTransporte_id ?? v.medioTransporteId ?? v.MedioTransporte?.id ?? '',
                                          usuarioEmpresa_id: v.usuarioEmpresa_id ?? v.usuarioEmpresaId ?? v.UsuarioEmpresa?.id ?? '',
                                        });
                                        setShowEditTripModal(true);
                                      }}
                                    />
                                    <IconButton
                                      icon={Trash2}
                                      label="Eliminar viaje"
                                      variant="danger"
                                      onClick={() => handleDeleteTrip(v.id, `${v.origenLocalidad} → ${v.destinoLocalidad}`)}
                                    />
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </DashboardTable>
                  )}
                </Card>
              </div>
            )}

            {activeTab === 'reservas' && (
              <div className="animate-fade-in dashboard-tab">
                <Card className="table-card" padded={false}>
                  {reservasVista.length === 0 ? (
                    <EmptyState
                      icon={BookmarkCheck}
                      title="No hay reservas registradas"
                      description={isSuperAdmin && !filtraEmpresa ? 'Todavía no se realizaron reservas en el sistema.' : 'Todavía no se realizaron reservas para esta empresa.'}
                    />
                  ) : (
                    <DashboardTable
                      headers={isSuperAdmin ? ['Reserva / Viaje', 'Empresa', 'Cliente', 'Pasajeros', 'Estado', 'Acciones'] : ['Reserva / Viaje', 'Cliente', 'Pasajeros', 'Estado', 'Acciones']}
                      caption="Listado de reservas"
                    >
                      {reservasVista.map((res) => {
                        const cantPasajeros = pasajerosDeReserva(res);
                        const clienteNombre = res.Usuario
                          ? `${res.Usuario.nombre} ${res.Usuario.apellido}`
                          : 'Cliente sin datos';
                        const cancelada = res.eliminado === 'si';
                        return (
                          <tr key={res.id}>
                            <td>
                              <div className="dashboard-table__title">
                                #{res.id} · {res.Viaje?.origenLocalidad} → {res.Viaje?.destinoLocalidad}
                              </div>
                              <div className="dashboard-table__text">
                                {res.Viaje?.fechaViaje} · {formatTime(res.Viaje?.horarioSalida)} hs
                              </div>
                            </td>
                            {isSuperAdmin && (
                              <td>
                                <div className="dashboard-table__title">{res.empresa?.nombre || res.Viaje?.MedioTransporte?.Empresa?.nombre || 'Sin empresa'}</div>
                              </td>
                            )}
                            <td>
                              <div className="dashboard-table__title">{clienteNombre}</div>
                              <div className="dashboard-table__text">{res.Usuario?.telefono || 'Sin teléfono'}</div>
                            </td>
                            <td>
                              <Badge variant="primary">
                                {cantPasajeros} pasajero{cantPasajeros !== 1 ? 's' : ''}
                              </Badge>
                            </td>
                            <td>
                              <Badge variant={cancelada ? 'error' : res.pagado ? 'success' : 'warning'}>
                                {cancelada ? 'Cancelada' : res.pagado ? 'Pagada' : 'Pago pendiente'}
                              </Badge>
                            </td>
                            <td>
                              <div className="dashboard-actions-cell">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedReserva(res);
                                    setShowReservaDetailModal(true);
                                  }}
                                  ariaLabel="Ver detalle de reserva"
                                >
                                  <BookmarkCheck size={16} /> Detalle
                                </Button>
                                {!cancelada && canABM && (
                                  <IconButton
                                    icon={Trash2}
                                    label="Cancelar reserva"
                                    variant="danger"
                                    onClick={() => handleCancelReserva(res.id)}
                                  />
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </DashboardTable>
                  )}
                </Card>
              </div>
            )}

            {activeTab === 'pagos' && (isSuperAdmin || isOwner) && (
              <PagosPanel esAdmin={isSuperAdmin} empresaId={filtraEmpresa ? empresaFiltroId : null} />
            )}

            {activeTab === 'flota' && (
              <div className="animate-fade-in dashboard-tab">
                <Card className="table-card" padded={false}>
                  {vehiculos.length === 0 ? (
                    <EmptyState
                      icon={Truck}
                      title="No hay unidades registradas"
                      description={canABM ? "Agregá tu primer minibús para poder crear viajes." : "No hay unidades registradas en la flota."}
                      action={canABM ? { label: 'Nueva unidad', onClick: () => setShowVehicleModal(true) } : undefined}
                    />
                  ) : (
                    <DashboardTable 
                      headers={canABM ? ['Unidad', 'Patente / Capacidad', 'Estado', 'Acciones'] : ['Unidad', 'Patente / Capacidad', 'Estado']} 
                      caption="Flota de vehículos"
                    >
                      {vehiculos.map((veh) => (
                        <tr key={veh.id}>
                          <td>
                            <div className="dashboard-table__title">{veh.nombre}</div>
                            <div className="dashboard-table__text">{veh.marca}</div>
                          </td>
                          <td>
                            <div className="dashboard-table__title">{veh.patente}</div>
                            <div className="dashboard-table__text">{veh.cantLugares} asientos</div>
                          </td>
                          <td>
                            <Badge variant="success">Activo</Badge>
                          </td>
                          {canABM && (
                            <td>
                              <IconButton
                                icon={Edit}
                                label="Editar unidad"
                                onClick={() => toast('Edición de unidades próximamente')}
                              />
                            </td>
                          )}
                        </tr>
                      ))}
                    </DashboardTable>
                  )}
                </Card>
              </div>
            )}

            {activeTab === 'choferes' && (
              <div className="animate-fade-in dashboard-tab">
                <Card className="table-card" padded={false}>
                  {empleados.length === 0 ? (
                    <EmptyState
                      icon={Users}
                      title="No hay personal registrado"
                      description={isOwner ? "Contratá choferes o secretarios de mostrador para tu empresa." : "No hay personal registrado en la empresa."}
                      action={isOwner ? { label: 'Contratar personal', onClick: () => setShowEmployeeModal(true) } : undefined}
                    />
                  ) : (
                    <DashboardTable headers={['Nombre', 'Documento', 'Rol', 'Estado', 'Acciones']} caption="Personal de la empresa">
                      {empleados.map((emp) => {
                        const perfilId = getProfileId(emp);
                        return (
                          <tr key={emp.id}>
                            <td>
                              <div className="dashboard-table__title">{getFullName(emp)}</div>
                              <div className="dashboard-table__text">{emp.Usuario?.email || emp.email || ''}</div>
                            </td>
                            <td>
                              <div className="dashboard-table__title">{emp.Usuario?.dni || emp.dni || 'S/D'}</div>
                            </td>
                            <td>
                              <Badge variant={getRoleBadgeVariant(perfilId)}>{getRoleLabel(perfilId)}</Badge>
                            </td>
                            <td>
                              <Badge variant="success">Activo</Badge>
                            </td>
                            <td>
                              <IconButton
                                icon={Edit}
                                label="Editar personal"
                                onClick={() => toast('Edición de personal próximamente')}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </DashboardTable>
                  )}
                </Card>
              </div>
            )}

            {activeTab === 'estadisticas' && (
              <div className="animate-fade-in dashboard-tab">
                <div className="stats-grid">
                  <StatCard icon={Users} label="Ocupación estimada" value={`${ocupacion}%`} variant="primary" />
                  <StatCard icon={DollarSign} label="Ingresos estimados" value={formatCurrency(totalIngresos)} />
                  <StatCard icon={Bus} label="Viajes activos" value={viajesVista.length} variant="accent" />
                  <StatCard icon={BookmarkCheck} label="Reservas activas" value={reservasActivas.length} variant="success" />
                </div>
                <div className="chart-row">
                  <Card className="dashboard-chart-card">
                    <h3 className="dashboard-chart-card__title">Reservas por día (semana actual)</h3>
                    <InteractiveChart
                      options={{
                        ...chartCommonOptions,
                        chart: { ...chartCommonOptions.chart, id: 'stats-weekly' },
                        xaxis: { categories: weekDays.map((d) => d.label), labels: { style: { colors: 'var(--text-muted)' } } },
                        yaxis: { labels: { style: { colors: 'var(--text-muted)' } } },
                        colors: ['var(--color-primary)'],
                      }}
                      series={[{ name: 'Reservas', data: weeklyReservations }]}
                      type="area"
                      height={320}
                    />
                  </Card>
                  <Card className="dashboard-chart-card">
                    <h3 className="dashboard-chart-card__title">Destinos más elegidos (pasajeros por ruta)</h3>
                    <InteractiveChart
                      options={{
                        ...chartCommonOptions,
                        chart: { ...chartCommonOptions.chart, id: 'stats-routes' },
                        xaxis: { categories: topRoutes.map((r) => r[0]), labels: { style: { colors: 'var(--text-muted)' } } },
                        yaxis: { labels: { style: { colors: 'var(--text-muted)' } } },
                        plotOptions: { bar: { borderRadius: 8 } },
                        colors: ['var(--color-accent)'],
                      }}
                      series={[{ name: 'Pasajeros', data: topRoutes.map((r) => r[1]) }]}
                      type="bar"
                      height={320}
                    />
                  </Card>
                </div>
                {isSuperAdmin && (
                  <Card className="table-card" padded={false} style={{ marginTop: 'var(--space-6)' }}>
                    <div style={{ padding: 'var(--space-4)', borderBottom: '1px solid var(--border-color)' }}>
                      <h3 style={{ margin: 0, fontSize: 'var(--font-size-base)', fontWeight: 600 }}>Ganancias por empresa</h3>
                      <p className="dashboard-table__text" style={{ margin: '4px 0 0' }}>
                        Ingresos estimados = precio × pasajeros de las reservas activas. Cobrado y comisión salen de los pagos aprobados.
                      </p>
                    </div>
                    <DashboardTable
                      headers={['Empresa', 'Viajes', 'Reservas', 'Pasajeros', 'Ingresos estimados', 'Cobrado', 'Tu comisión', 'Neto empresa']}
                      caption="Ganancias por empresa"
                    >
                      {resumenPorEmpresa.length === 0 && (
                        <tr><td colSpan={8}><div className="dashboard-table__text">No hay empresas para mostrar.</div></td></tr>
                      )}
                      {resumenPorEmpresa.map((f) => (
                        <tr key={f.id}>
                          <td>
                            <button type="button" className="dashboard-link-btn" onClick={() => setEmpresaFiltro(String(f.id))} title="Ver solo esta empresa">
                              {f.nombre}
                            </button>
                            {f.comisionPorcentaje != null && <div className="dashboard-table__text">Comisión {f.comisionPorcentaje}%</div>}
                          </td>
                          <td>{f.viajes}</td>
                          <td>{f.reservas}</td>
                          <td>{f.pasajeros}</td>
                          <td><div className="dashboard-table__title">{formatCurrency(f.ingresosEstimados)}</div></td>
                          <td>{formatCurrency(f.cobrado)}</td>
                          <td><div className="dashboard-table__title" style={{ color: 'var(--color-success)' }}>{formatCurrency(f.comision)}</div></td>
                          <td>{formatCurrency(f.neto)}</td>
                        </tr>
                      ))}
                    </DashboardTable>
                  </Card>
                )}
              </div>
            )}

            {activeTab === 'mi-empresa' && (
              <div className="animate-fade-in dashboard-tab">
                {miEmpresa ? (
                  <>
                    <Card>
                      <div className="dashboard-company-header">
                        <div className="dashboard-company-logo">
                          <Building2 size={32} aria-hidden="true" />
                        </div>
                        <div>
                          <h2 className="dashboard-company-name">{miEmpresa.nombre}</h2>
                          <p className="dashboard-company-meta">CUIT: {miEmpresa.cuit || 'S/C'}</p>
                        </div>
                      </div>
                      <div className="dashboard-company-grid">
                        <div className="dashboard-company-item">
                          <MapPin size={18} aria-hidden="true" />
                          <div>
                            <span>Dirección</span>
                            <b>{miEmpresa.direccion || 'S/D'}</b>
                          </div>
                        </div>
                        <div className="dashboard-company-item">
                          <Phone size={18} aria-hidden="true" />
                          <div>
                            <span>Teléfono</span>
                            <b>{miEmpresa.telefono || 'S/D'}</b>
                          </div>
                        </div>
                        <div className="dashboard-company-item">
                          <Mail size={18} aria-hidden="true" />
                          <div>
                            <span>Email</span>
                            <b>{miEmpresa.email || 'S/D'}</b>
                          </div>
                        </div>
                        <div className="dashboard-company-item">
                          <IdCard size={18} aria-hidden="true" />
                          <div>
                            <span>Localidad</span>
                            <b>{miEmpresa.Localidad?.nombre || 'S/D'}</b>
                          </div>
                        </div>
                      </div>
                    </Card>

                    {/* Configuración de Mercado Pago & Acreditación de Fondos */}
                    <Card style={{ marginTop: 'var(--space-5)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
                        <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                          <div style={{ padding: 'var(--space-2)', background: 'var(--color-primary-light, rgba(239, 68, 68, 0.1))', borderRadius: 'var(--radius-md)', color: 'var(--color-primary)' }}>
                            <CreditCard size={24} />
                          </div>
                          <div>
                            <h3 style={{ margin: 0, fontSize: 'var(--font-size-base)', fontWeight: 600 }}>Mercado Pago & Cobros de Pasajes</h3>
                            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}>
                              Acreditación directa en tu cuenta bancaria / Mercado Pago
                            </p>
                          </div>
                        </div>
                        {miEmpresa.mp_vinculado ? (
                          <Badge variant="success">Cuenta Vinculada ✅</Badge>
                        ) : (
                          <Badge variant="warning">Sin vincular ⚠️</Badge>
                        )}
                      </div>

                      <div style={{ background: 'var(--bg-secondary, #f8fafc)', padding: 'var(--space-4)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-4)', border: '1px solid var(--border-color)' }}>
                        <p style={{ margin: 0, fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                          • <b>Comisión de servicio de la plataforma:</b> {miEmpresa.comision_porcentaje || 10}%<br />
                          • <b>Ingresos netos que recibe tu empresa:</b> {100 - (miEmpresa.comision_porcentaje || 10)}% por cada boleto vendido.<br />
                          {miEmpresa.mp_vinculado
                            ? '• Tu cuenta de Mercado Pago está conectada. Los cobros de tus viajes se depositan directamente en tu cuenta con el split automático de comisiones.'
                            : '• Conectá tu cuenta de Mercado Pago para que los clientes te abonen los pasajes directamente y recibas los fondos de manera automática e inmediata.'}
                        </p>
                      </div>

                      <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                        {!miEmpresa.mp_vinculado ? (
                          <Button onClick={() => handleVincularMpEmpresa(miEmpresa.id)}>
                            <Link2 size={18} /> Vincular Mercado Pago
                          </Button>
                        ) : (
                          <Button variant="danger" size="sm" onClick={() => handleDesvincularMp(miEmpresa.id)}>
                            Desvincular Mercado Pago
                          </Button>
                        )}
                      </div>
                    </Card>
                  </>
                ) : (
                  <EmptyState
                    icon={Building2}
                    title="No hay datos de la empresa"
                    description="Todavía no se cargó la información de tu empresa."
                  />
                )}
              </div>
            )}

            {activeTab === 'usuarios' && isSuperAdmin && (
              <div className="animate-fade-in dashboard-tab">
                <div className="dashboard-chips" role="group" aria-label="Filtrar por perfil">
                  {PERFILES_FILTRO.map((p) => {
                    const cantidad = p.id === ''
                      ? allUsers.filter((u) => !filtraEmpresa || Number(empresaIdDeUsuario(u)) === empresaFiltroId).length
                      : allUsers.filter((u) => Number(u.perfil_id) === p.id && (!filtraEmpresa || Number(empresaIdDeUsuario(u)) === empresaFiltroId)).length;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        className={`dashboard-view-mode-tab ${String(perfilFiltro) === String(p.id) ? 'dashboard-view-mode-tab--active' : ''}`}
                        onClick={() => setPerfilFiltro(p.id)}
                        aria-pressed={String(perfilFiltro) === String(p.id)}
                      >
                        <span>{p.label}</span>
                        <span className="dashboard-view-mode-tab__count">{cantidad}</span>
                      </button>
                    );
                  })}
                </div>
                <Card className="table-card" padded={false}>
                  {usuariosVista.length === 0 ? (
                    <EmptyState
                      icon={Users}
                      title="No hay usuarios para mostrar"
                      description="Probá con otro perfil o con otra empresa."
                    />
                  ) : (
                    <DashboardTable headers={['Nombre', 'Usuario', 'Contacto', 'Perfil', 'Empresa']} caption="Usuarios del sistema">
                      {usuariosVista.map((u) => {
                        const perfilId = Number(u.perfil_id);
                        return (
                          <tr key={u.id}>
                            <td>
                              <div className="dashboard-table__title">{u.nombre} {u.apellido}</div>
                              <div className="dashboard-table__text">DNI {u.dni}</div>
                            </td>
                            <td>
                              <div className="dashboard-table__title">{u.usuario}</div>
                              {u.verificado === false && <div className="dashboard-table__text">Email sin verificar</div>}
                            </td>
                            <td>
                              <div className="dashboard-table__title">{u.email}</div>
                              <div className="dashboard-table__text">{u.telefono || 'Sin teléfono'}</div>
                            </td>
                            <td>
                              <Badge variant={getRoleBadgeVariant(perfilId)}>{getRoleLabel(perfilId)}</Badge>
                            </td>
                            <td>
                              <div className="dashboard-table__title">
                                {u.empresa?.nombre || (u.id_empresa ? `Empresa #${u.id_empresa}` : '—')}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </DashboardTable>
                  )}
                </Card>
              </div>
            )}

            {activeTab === 'comisiones' && isSuperAdmin && (
              <div className="animate-fade-in dashboard-tab">
                <div className="dashboard-tab__toolbar">
                  <div>
                    <h2 className="dashboard-section-title">{filtraEmpresa ? `Ganancias de ${empresaFiltroNombre}` : 'Ganancias por empresa'}</h2>
                    <p className="dashboard-section-description">
                      Supervisión de recaudación, comisiones de plataforma para el Super Admin y vinculación Marketplace.
                    </p>
                  </div>
                  <Button variant="secondary" onClick={fetchMetricasComisiones} disabled={loadingComisiones}>
                    {loadingComisiones ? 'Actualizando…' : 'Actualizar métricas'}
                  </Button>
                </div>

                {/* Tarjetas KPI de Comisiones */}
                <div className="stats-grid" style={{ marginBottom: 'var(--space-6)' }}>
                  <StatCard
                    icon={DollarSign}
                    label="Facturación Total Pasajes"
                    value={formatCurrency(comisionesVista?.resumen?.totalRecaudado || 0)}
                    variant="primary"
                  />
                  <StatCard
                    icon={ShieldCheck}
                    label="Tus Ganancias (Comisiones)"
                    value={formatCurrency(comisionesVista?.resumen?.totalComisionesPlataforma || 0)}
                    variant="success"
                  />
                  <StatCard
                    icon={Truck}
                    label="Liquidación Neta Empresas"
                    value={formatCurrency(comisionesVista?.resumen?.totalNetoEmpresas || 0)}
                    variant="accent"
                  />
                  <StatCard
                    icon={TrendingUp}
                    label="Comisión Promedio Plataforma"
                    value={`${comisionesVista?.resumen?.comisionPromedioPorcentaje || 10}%`}
                    variant="default"
                  />
                </div>

                {/* Tabla de Empresas y sus comisiones */}
                <Card className="table-card" padded={false} style={{ marginBottom: 'var(--space-6)' }}>
                  <div style={{ padding: 'var(--space-4)', borderBottom: '1px solid var(--border-color)' }}>
                    <h3 style={{ margin: 0, fontSize: 'var(--font-size-base)', fontWeight: 600 }}>Ganancias y comisión por empresa</h3>
                  </div>
                  <DashboardTable
                    headers={['Empresa', 'Ventas', 'Total Vendido', 'Tu Comisión ($)', '% Comisión', 'Mercado Pago', 'Acciones']}
                    caption="Comisiones por empresa"
                  >
                    {(comisionesVista?.empresas || []).length === 0 && (
                      <tr><td colSpan={7}><div className="dashboard-table__text">{loadingComisiones ? 'Cargando…' : 'Sin datos de empresas.'}</div></td></tr>
                    )}
                    {(comisionesVista?.empresas || []).map((emp) => (
                      <tr key={emp.empresaId}>
                        <td>
                          <div className="dashboard-table__title">{emp.nombre}</div>
                          <div className="dashboard-table__text">CUIT: {emp.cuit || 'S/D'} • {emp.email}</div>
                        </td>
                        <td>
                          <Badge variant="default">{emp.cantidadVentas} pasajes</Badge>
                        </td>
                        <td>
                          <div className="dashboard-table__title">{formatCurrency(emp.totalRecaudado)}</div>
                        </td>
                        <td>
                          <div className="dashboard-table__title" style={{ color: 'var(--color-success)' }}>
                            {formatCurrency(emp.totalComision)}
                          </div>
                        </td>
                        <td>
                          <Badge variant="primary" style={{ fontSize: '0.9rem', fontWeight: 600 }}>
                            {emp.comisionPorcentaje}%
                          </Badge>
                        </td>
                        <td>
                          {emp.mpVinculado ? (
                            <Badge variant="success">Vinculado ✅</Badge>
                          ) : (
                            <Badge variant="warning">Pendiente ⚠️</Badge>
                          )}
                        </td>
                        <td>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setEditingComisionEmpresa(emp);
                              setNuevaComisionValor(String(emp.comisionPorcentaje));
                            }}
                          >
                            Editar %
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </DashboardTable>
                </Card>

                {/* Historial de Transacciones con Desglose de Comisiones */}
                <Card className="table-card" padded={false}>
                  <div style={{ padding: 'var(--space-4)', borderBottom: '1px solid var(--border-color)' }}>
                    <h3 style={{ margin: 0, fontSize: 'var(--font-size-base)', fontWeight: 600 }}>Últimas transacciones y comisiones retenidas</h3>
                  </div>
                  <DashboardTable
                    headers={['ID Pago', 'Fecha', 'Viaje / Empresa', 'Total Cobrado', 'Tu Comisión', 'Neto Empresa']}
                    caption="Últimas transacciones"
                  >
                    {(comisionesVista?.ultimasTransacciones || []).length === 0 && (
                      <tr><td colSpan={6}><div className="dashboard-table__text">{loadingComisiones ? 'Cargando…' : 'Todavía no hay pagos aprobados.'}</div></td></tr>
                    )}
                    {(comisionesVista?.ultimasTransacciones || []).map((tx) => (
                      <tr key={tx.pagoId}>
                        <td>
                          <div className="dashboard-table__title">#PAGO-{tx.pagoId}</div>
                          <div className="dashboard-table__text">Reserva #{tx.reservaId}</div>
                        </td>
                        <td>
                          <div className="dashboard-table__text">{new Date(tx.fecha).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
                        </td>
                        <td>
                          <div className="dashboard-table__title">{tx.viaje || 'Viaje'}</div>
                          <div className="dashboard-table__text">{tx.empresa?.nombre || 'Empresa'}</div>
                        </td>
                        <td>
                          <div className="dashboard-table__title">{formatCurrency(tx.montoTotal)}</div>
                        </td>
                        <td>
                          <div className="dashboard-table__title" style={{ color: 'var(--color-success)' }}>
                            {formatCurrency(tx.comisionPlataforma)} ({tx.porcentajeComision}%)
                          </div>
                        </td>
                        <td>
                          <div className="dashboard-table__text">{formatCurrency(tx.netoEmpresa)}</div>
                        </td>
                      </tr>
                    ))}
                  </DashboardTable>
                </Card>
                {/* Explicación del modelo Marketplace y Split */}
                <Card style={{ marginTop: 'var(--space-6)', borderLeft: '4px solid var(--color-primary)' }}>
                  <div style={{ display: 'flex', gap: 'var(--space-4)', alignItems: 'flex-start' }}>
                    <div style={{ padding: 'var(--space-2)', background: 'var(--color-primary-light, rgba(239, 68, 68, 0.1))', borderRadius: 'var(--radius-md)', color: 'var(--color-primary)' }}>
                      <DollarSign size={24} />
                    </div>
                    <div>
                      <h3 style={{ margin: '0 0 var(--space-2) 0', fontSize: 'var(--font-size-base)', fontWeight: 600 }}>
                        ¿Cómo cobrás tus comisiones en esta plataforma?
                      </h3>
                      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', lineHeight: 1.6 }}>
                        • <b>Mercado Pago Marketplace Split:</b> Cuando una empresa vincula su cuenta de Mercado Pago, la plataforma divide el dinero en el mismo segundo en que el pasajero paga: la comisión pactada entra automáticamente a tu cuenta de Super Admin y el neto va a la cuenta de la empresa.<br />
                        • <b>Eficiencia impositiva:</b> Vos sólo facturás tu comisión por servicio de intermediación tecnológica, sin retenciones sobre el pasaje completo.<br />
                        • <b>Modo de contingencia / Demo:</b> Si la empresa aún no vinculó su cuenta o se usa la cuenta general, los cobros se registran contablemente en el sistema con el desglose exacto de comisiones para control o liquidación.
                      </p>
                    </div>
                  </div>
                </Card>

              </div>
            )}

            {activeTab === 'configuracion' && isOwner && (
              <div className="animate-fade-in dashboard-tab">
                {!miEmpresa ? (
                  <EmptyState icon={Building2} title="No hay datos de la empresa" description="Tu usuario no está asociado a ninguna empresa." />
                ) : (() => {
                  const campo = (k) => empresaCambios[k] ?? miEmpresa[k] ?? '';
                  const cambiar = (k) => (e) => setEmpresaCambios((prev) => ({ ...prev, [k]: e.target.value }));
                  const hayCambios = Object.keys(empresaCambios).some((k) => String(empresaCambios[k]) !== String(miEmpresa[k] ?? ''));
                  const guardar = async (event) => {
                    event.preventDefault();
                    const data = {};
                    for (const k of ['nombre', 'direccion', 'telefono', 'email', 'localidad_id']) {
                      if (k in empresaCambios && String(empresaCambios[k]) !== String(miEmpresa[k] ?? '')) data[k] = empresaCambios[k];
                    }
                    if (data.telefono) data.telefono = String(data.telefono).replace(/\D/g, '');
                    if (data.localidad_id) data.localidad_id = Number(data.localidad_id);
                    try {
                      setGuardandoEmpresa(true);
                      await empresaService.actualizar(miEmpresa.id, data);
                      toast.success('Datos de la empresa actualizados');
                      setEmpresaCambios({});
                      fetchData();
                    } catch (error) {
                      toast.error(error.response?.data?.errors?.[0]?.msg || error.response?.data?.message || 'No se pudieron guardar los cambios');
                    } finally {
                      setGuardandoEmpresa(false);
                    }
                  };
                  return (
                    <>
                      <Card>
                        <h3 style={{ margin: '0 0 4px', fontSize: 'var(--font-size-base)', fontWeight: 700 }}>Datos de la empresa</h3>
                        <p className="dashboard-table__text" style={{ margin: '0 0 var(--space-4)' }}>
                          Así aparece tu empresa ante los pasajeros. El CUIT solo lo puede cambiar el administrador de la plataforma.
                        </p>
                        <form onSubmit={guardar} className="dashboard-modal-form">
                          <div className="dashboard-form-grid">
                            <InputField label="Nombre" value={campo('nombre')} onChange={cambiar('nombre')} required />
                            <InputField label="CUIT" value={miEmpresa.cuit || ''} disabled readOnly />
                            <InputField label="Dirección" value={campo('direccion')} onChange={cambiar('direccion')} required />
                            <InputField label="Teléfono" inputMode="tel" value={campo('telefono')} onChange={cambiar('telefono')} required />
                            <InputField label="Correo electrónico" type="email" value={campo('email')} onChange={cambiar('email')} required />
                            <SelectField label="Localidad" value={String(campo('localidad_id'))} onChange={cambiar('localidad_id')} required placeholder="Seleccionar localidad...">
                              {localidades.map((localidad) => (
                                <option key={localidad.id} value={localidad.id}>{localidad.nombre}</option>
                              ))}
                            </SelectField>
                          </div>
                          <div className="dashboard-modal-actions">
                            <Button type="button" variant="secondary" disabled={!hayCambios || guardandoEmpresa} onClick={() => setEmpresaCambios({})}>Descartar cambios</Button>
                            <Button type="submit" disabled={!hayCambios || guardandoEmpresa}>{guardandoEmpresa ? 'Guardando…' : 'Guardar cambios'}</Button>
                          </div>
                        </form>
                      </Card>
                      <Card style={{ marginTop: 'var(--space-5)' }}>
                        <div className="dashboard-card-head" style={{ padding: 0, border: 'none' }}>
                          <div>
                            <h3 style={{ margin: 0, fontSize: 'var(--font-size-base)', fontWeight: 700 }}>Cobros con Mercado Pago</h3>
                            <p className="dashboard-table__text" style={{ margin: '4px 0 0' }}>
                              {miEmpresa.mp_vinculado ? 'Tu cuenta está vinculada.' : 'Todavía no vinculaste tu cuenta.'} Comisión de la plataforma: {miEmpresa.comision_porcentaje ?? 10}%.
                            </p>
                          </div>
                          <Button variant="secondary" onClick={() => setActiveTab('mi-empresa')}>
                            <CreditCard size={16} /> {miEmpresa.mp_vinculado ? 'Ver cuenta' : 'Vincular cuenta'}
                          </Button>
                        </div>
                      </Card>
                    </>
                  );
                })()}
              </div>
            )}

            {activeTab === 'empresas' && isSuperAdmin && (
              <div className="animate-fade-in dashboard-tab">
                {isSuperAdmin && (
                  <div className="dashboard-tab__toolbar">
                    <div>
                      <h2 className="dashboard-section-title">Empresas del sistema</h2>
                      <p className="dashboard-section-description">Alta y supervisión de todas las empresas registradas.</p>
                    </div>
                    <Button onClick={() => setShowCompanyModal(true)}>
                      <Plus size={18} /> Nueva empresa
                    </Button>
                  </div>
                )}
                <Card className="table-card" padded={false}>
                  {empresas.length === 0 ? (
                    <EmptyState
                      icon={Building2}
                      title="No hay empresas registradas"
                      description="No se encontraron otras empresas en el sistema."
                    />
                  ) : (
                    <DashboardTable
                      headers={['Nombre', 'CUIT', 'Contacto', 'Estado', ...(isSuperAdmin ? ['Comisión Plataforma'] : []), 'Dueño']}
                      caption="Empresas registradas"
                    >
                      {empresas.map((emp) => {
                        const dueno = empresaOwners[emp.id] ||
                          emp.dueno ||
                          (emp.Usuarios?.find((u) => Number(u.perfil_id || u.perfilId) === PROFILES.EMPRESA)) ||
                          allUsers.find((u) =>
                            String(u.id_empresa || u.idEmpresa || u.UsuarioEmpresas?.[0]?.id_empresa) === String(emp.id) &&
                            Number(u.perfil_id || u.perfilId) === PROFILES.EMPRESA
                          );
                        return (
                          <tr key={emp.id}>
                            <td>
                              <div className="dashboard-table__title">{emp.nombre}</div>
                              <div className="dashboard-table__text">{emp.direccion}</div>
                            </td>
                            <td>
                              <div className="dashboard-table__title">{emp.cuit}</div>
                            </td>
                            <td>
                              <div className="dashboard-table__title">{emp.telefono}</div>
                              <div className="dashboard-table__text">{emp.email}</div>
                            </td>
                            <td>
                              <Badge variant={emp.eliminado === 'si' ? 'error' : 'success'}>
                                {emp.eliminado === 'si' ? 'Inactiva' : 'Activa'}
                              </Badge>
                            </td>
                            {isSuperAdmin && (
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                                  <Badge variant="primary" style={{ fontWeight: 700 }}>
                                    {emp.comision_porcentaje ?? 10}%
                                  </Badge>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => {
                                      setEditingComisionEmpresa({ empresaId: emp.id, nombre: emp.nombre, comisionPorcentaje: emp.comision_porcentaje ?? 10 });
                                      setNuevaComisionValor(String(emp.comision_porcentaje ?? 10));
                                    }}
                                    ariaLabel={`Editar comisión de ${emp.nombre}`}
                                  >
                                    <Edit size={14} />
                                  </Button>
                                </div>
                              </td>
                            )}
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
                                <div>
                                  {dueno ? (
                                    <>
                                      <div className="dashboard-table__title" style={{ fontWeight: 600 }}>{dueno.nombre} {dueno.apellido}</div>
                                      <div className="dashboard-table__text" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                        {dueno.email || (dueno.usuario ? `@${dueno.usuario}` : '')}
                                      </div>
                                    </>
                                  ) : (
                                    <span className="dashboard-table__text" style={{ color: 'var(--text-muted)' }}>Sin asignar</span>
                                  )}
                                </div>
                                {isSuperAdmin && (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => {
                                      setSelectedEmpresaForOwner({
                                        ...emp,
                                        selectedUserId: dueno?.id || ''
                                      });
                                      setShowAssignOwnerModal(true);
                                    }}
                                  >
                                    {dueno ? 'Cambiar' : 'Asignar'}
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </DashboardTable>
                  )}
                </Card>
              </div>
            )}
          </>
        )}
      </main>

      {showCompanyModal && isSuperAdmin && (
        <Modal
          title="Dar de alta una empresa"
          subtitle="Registrá una nueva empresa operadora en V&V."
          onClose={() => setShowCompanyModal(false)}
        >
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              try {
                await empresaService.crear({
                  ...nuevaEmpresa,
                  cuit: nuevaEmpresa.cuit.replace(/\D/g, ''),
                  telefono: nuevaEmpresa.telefono.replace(/\D/g, ''),
                  localidad_id: Number(nuevaEmpresa.localidad_id),
                });
                toast.success('Empresa creada correctamente');
                setNuevaEmpresa({ nombre: '', direccion: '', cuit: '', telefono: '', email: '', localidad_id: '' });
                setShowCompanyModal(false);
                fetchData();
              } catch (error) {
                const validationErrors = error.response?.data?.errors;
                toast.error(validationErrors?.[0]?.msg || error.response?.data?.message || 'No se pudo crear la empresa');
              }
            }}
            className="dashboard-modal-form"
          >
            <div className="dashboard-form-grid">
              <InputField label="Nombre" value={nuevaEmpresa.nombre} onChange={(e) => setNuevaEmpresa({ ...nuevaEmpresa, nombre: e.target.value })} required />
              <InputField label="Dirección" value={nuevaEmpresa.direccion} onChange={(e) => setNuevaEmpresa({ ...nuevaEmpresa, direccion: e.target.value })} required />
              <InputField label="CUIT" inputMode="numeric" value={nuevaEmpresa.cuit} onChange={(e) => setNuevaEmpresa({ ...nuevaEmpresa, cuit: e.target.value })} required />
              <InputField label="Teléfono" inputMode="tel" value={nuevaEmpresa.telefono} onChange={(e) => setNuevaEmpresa({ ...nuevaEmpresa, telefono: e.target.value })} required />
              <InputField label="Correo electrónico" type="email" value={nuevaEmpresa.email} onChange={(e) => setNuevaEmpresa({ ...nuevaEmpresa, email: e.target.value })} required />
              <SelectField
                label="Localidad"
                value={nuevaEmpresa.localidad_id}
                onChange={(e) => setNuevaEmpresa({ ...nuevaEmpresa, localidad_id: e.target.value })}
                required
                placeholder="Seleccionar localidad..."
              >
                {localidades.map((localidad) => (
                  <option key={localidad.id} value={localidad.id}>{localidad.nombre}</option>
                ))}
              </SelectField>
            </div>
            <div className="dashboard-modal-actions">
              <Button type="button" variant="secondary" onClick={() => setShowCompanyModal(false)}>Cancelar</Button>
              <Button type="submit">Crear empresa</Button>
            </div>
          </form>
        </Modal>
      )}

      {showAssignOwnerModal && selectedEmpresaForOwner && (
        <Modal
          className="dashboard-modal-card--sm"
          title="Asignar Dueño"
          subtitle={`Seleccioná el usuario que administrará ${selectedEmpresaForOwner.nombre}`}
          onClose={() => { setShowAssignOwnerModal(false); setSelectedEmpresaForOwner(null); }}
        >
          <div className="dashboard-modal-form">
            <div style={{
              background: 'rgba(37, 99, 235, 0.05)',
              border: '1px solid rgba(37, 99, 235, 0.15)',
              borderRadius: '12px',
              padding: '14px 16px',
              fontSize: 'var(--text-sm)',
              color: 'var(--color-text)',
              lineHeight: 1.5
            }}>
              El usuario seleccionado obtendrá el rol de <strong>Dueño de Empresa</strong> y tendrá acceso a la gestión operativa de <strong>{selectedEmpresaForOwner.nombre}</strong>.
            </div>

            <SelectField
              label="Usuario del Sistema"
              value={selectedEmpresaForOwner.selectedUserId || ''}
              onChange={(e) => setSelectedEmpresaForOwner({ ...selectedEmpresaForOwner, selectedUserId: Number(e.target.value) })}
              required
              placeholder="Seleccionar usuario..."
            >
              {allUsers
                .filter(u => Number(u.perfil_id) !== PROFILES.ADMINISTRADOR)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre} {u.apellido} ({u.usuario}) - {getRoleLabel(u.perfil_id)}
                  </option>
                ))}
            </SelectField>

            <div className="dashboard-modal-actions">
              <Button type="button" variant="secondary" onClick={() => { setShowAssignOwnerModal(false); setSelectedEmpresaForOwner(null); }}>
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={async () => {
                  if (!selectedEmpresaForOwner.selectedUserId) {
                    toast.error('Seleccioná un usuario');
                    return;
                  }
                  try {
                    await empresaService.asignarDueno(selectedEmpresaForOwner.id, selectedEmpresaForOwner.selectedUserId);
                    const selectedUser = allUsers.find(u => Number(u.id) === Number(selectedEmpresaForOwner.selectedUserId));
                    if (selectedUser) {
                      setEmpresaOwners(prev => ({
                        ...prev,
                        [selectedEmpresaForOwner.id]: {
                          ...selectedUser,
                          perfil_id: PROFILES.EMPRESA
                        }
                      }));
                    }
                    toast.success('Dueño asignado correctamente');
                    setShowAssignOwnerModal(false);
                    setSelectedEmpresaForOwner(null);
                    await fetchData();
                  } catch (err) {
                    toast.error(err.response?.data?.message || 'Error al asignar dueño');
                  }
                }}
              >
                Asignar como Dueño
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {showEmployeeModal && isOwner && (
        <Modal
          title="Contratar personal"
          subtitle="Completá los datos del nuevo empleado."
          onClose={() => setShowEmployeeModal(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const empId = user.empresa_id || miEmpresa?.id;
                if (!empId) {
                  toast.error('Tu usuario no está asociado a ninguna empresa.');
                  return;
                }
                await usuarioService.registrarEmpleado(empId, nuevoEmpleado);
                toast.success('¡Empleado contratado y registrado!');
                setShowEmployeeModal(false);
                setNuevoEmpleado({
                  nombre: '',
                  apellido: '',
                  dni: '',
                  email: '',
                  usuario: '',
                  contrasenia: '',
                  perfil_id: '',
                });
                fetchData();
              } catch (err) {
                toast.error(err.response?.data?.message || 'Error al registrar empleado');
              }
            }}
            className="dashboard-modal-form"
          >
            <div className="dashboard-form-grid">
              <InputField
                label="Nombre"
                value={nuevoEmpleado.nombre}
                onChange={(e) => setNuevoEmpleado({ ...nuevoEmpleado, nombre: e.target.value })}
                required
              />
              <InputField
                label="Apellido"
                value={nuevoEmpleado.apellido}
                onChange={(e) => setNuevoEmpleado({ ...nuevoEmpleado, apellido: e.target.value })}
                required
              />
              <InputField
                label="DNI"
                type="number"
                value={nuevoEmpleado.dni}
                onChange={(e) => setNuevoEmpleado({ ...nuevoEmpleado, dni: e.target.value })}
                required
              />
              <InputField
                label="Email"
                type="email"
                value={nuevoEmpleado.email}
                onChange={(e) => setNuevoEmpleado({ ...nuevoEmpleado, email: e.target.value })}
                required
              />
              <InputField
                label="Usuario (acceso)"
                value={nuevoEmpleado.usuario}
                placeholder="Opcional (se autogenera)"
                onChange={(e) => setNuevoEmpleado({ ...nuevoEmpleado, usuario: e.target.value })}
              />
              <InputField
                label="Contraseña"
                type="password"
                value={nuevoEmpleado.contrasenia}
                placeholder="Mín. 8, con mayúscula, número y símbolo"
                autoComplete="new-password"
                required
                minLength={8}
                onChange={(e) => setNuevoEmpleado({ ...nuevoEmpleado, contrasenia: e.target.value })}
              />
              <div className="dashboard-form-grid-full">
                <SelectField
                  label="Rol"
                  value={nuevoEmpleado.perfil_id}
                  onChange={(e) => setNuevoEmpleado({ ...nuevoEmpleado, perfil_id: e.target.value })}
                  required
                  placeholder="Elegir puesto..."
                >
                  <option value="4">Chofer de unidad</option>
                  <option value="3">Secretario de mostrador</option>
                </SelectField>
              </div>
            </div>
            <div className="dashboard-modal-actions">
              <Button type="button" variant="secondary" onClick={() => setShowEmployeeModal(false)}>
                Cancelar
              </Button>
              <Button type="submit">Confirmar contratación</Button>
            </div>
          </form>
        </Modal>
      )}

      {showTripModal && canABM && (
        <Modal title="Crear nuevo viaje" subtitle="Programá un servicio y asigná unidad y chofer." onClose={() => setShowTripModal(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const choferId = nuevoViaje.usuarioEmpresa_id;
                const vehiculoId = nuevoViaje.medioTransporte_id || vehiculos[0]?.id;
                if (!choferId) {
                  toast.error('Seleccioná un chofer con perfil de chofer');
                  return;
                }
                if (!vehiculoId) {
                  toast.error('Primero debés registrar un minibús en la flota');
                  return;
                }
                await viajeService.crear({
                  ...nuevoViaje,
                  usuarioEmpresa_id: parseInt(choferId, 10),
                  medioTransporte_id: parseInt(vehiculoId, 10),
                  precio: parseFloat(nuevoViaje.precio),
                });
                toast.success('¡Viaje creado con éxito!');
                setShowTripModal(false);
                setNuevoViaje({
                  origenLocalidad: '',
                  destinoLocalidad: '',
                  fechaViaje: '',
                  horarioSalida: '',
                  precio: '',
                  medioTransporte_id: '',
                  usuarioEmpresa_id: '',
                });
                fetchData();
              } catch (err) {
                toast.error(err.response?.data?.message || 'Error al crear el viaje');
              }
            }}
            className="dashboard-modal-form"
          >
            <div className="dashboard-form-grid">
              <LocationAutocomplete
                id="nuevo-viaje-origen"
                label="Origen"
                value={nuevoViaje.origenLocalidad}
                placeholder="Ej: San Roque"
                onChange={(value) => setNuevoViaje({ ...nuevoViaje, origenLocalidad: value })}
                required
              />
              <LocationAutocomplete
                id="nuevo-viaje-destino"
                label="Destino"
                value={nuevoViaje.destinoLocalidad}
                placeholder="Ej: Corrientes"
                onChange={(value) => setNuevoViaje({ ...nuevoViaje, destinoLocalidad: value })}
                required
              />
              <InputField
                label="Fecha"
                type="date"
                value={nuevoViaje.fechaViaje}
                onChange={(e) => setNuevoViaje({ ...nuevoViaje, fechaViaje: e.target.value })}
                required
              />
              <InputField
                label="Horario de salida"
                type="time"
                value={nuevoViaje.horarioSalida}
                onChange={(e) => setNuevoViaje({ ...nuevoViaje, horarioSalida: e.target.value })}
                required
              />
              <InputField
                label="Precio ($)"
                type="number"
                step="0.01"
                value={nuevoViaje.precio}
                placeholder="Ej: 8500"
                onChange={(e) => setNuevoViaje({ ...nuevoViaje, precio: e.target.value })}
                required
              />
              <SelectField
                label="Minibús / Vehículo"
                value={nuevoViaje.medioTransporte_id}
                onChange={(e) => setNuevoViaje({ ...nuevoViaje, medioTransporte_id: e.target.value })}
                required
                placeholder="Seleccionar unidad..."
              >
                {vehiculos.map((veh) => {
                  const label = [veh.nombre, veh.patente].filter(Boolean).join(' - ') || veh.marca || `Unidad #${veh.id}`;
                  return (
                    <option key={veh.id} value={veh.id}>
                      {label}
                    </option>
                  );
                })}
              </SelectField>
              <div className="dashboard-form-grid-full">
                <SelectField
                  label="Chofer asignado"
                  value={nuevoViaje.usuarioEmpresa_id}
                  onChange={(e) => setNuevoViaje({ ...nuevoViaje, usuarioEmpresa_id: e.target.value })}
                  required
                  placeholder={choferes.length === 0 ? 'No hay choferes disponibles' : 'Seleccionar chofer...'}
                >
                  {choferes.map((ch) => {
                    const chId = getChoferId(ch);
                    const tag = ch.empresaNombre || ch.Empresa?.nombre ? ` (${ch.empresaNombre || ch.Empresa?.nombre})` : '';
                    return (
                      <option key={chId} value={chId}>
                        {getFullName(ch)}{tag}
                      </option>
                    );
                  })}
                </SelectField>
                {choferes.length === 0 && (
                  <p className="dashboard-form-hint" style={{ color: 'var(--vv-warning)', marginTop: '0.25rem', fontSize: '0.85rem' }}>
                    No se encontraron choferes registrados. Podés registrar uno en la pestaña <strong>Personal</strong>.
                  </p>
                )}
              </div>
            </div>
            <div className="dashboard-modal-actions">
              <Button type="button" variant="secondary" onClick={() => setShowTripModal(false)}>
                Cancelar
              </Button>
              <Button type="submit">Publicar viaje</Button>
            </div>
          </form>
        </Modal>
      )}

      {showVehicleModal && canABM && (
        <Modal title="Añadir a la flota" subtitle="Registrá una nueva unidad disponible." onClose={() => setShowVehicleModal(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                // Para el personal la empresa sale de la sesión en el backend; el admin la indica.
                const empId = user.empresa_id || miEmpresa?.id;
                await transporteService.crear({
                  ...nuevoVehiculo,
                  ...(empId ? { empresa_id: parseInt(empId, 10) } : {}),
                  cantLugares: parseInt(nuevoVehiculo.cantLugares, 10),
                });
                toast.success('¡Vehículo agregado a la flota!');
                setShowVehicleModal(false);
                setNuevoVehiculo({ nombre: '', patente: '', marca: '', cantLugares: 19 });
                fetchData();
              } catch (err) {
                toast.error(err.response?.data?.message || 'Error al agregar vehículo');
              }
            }}
            className="dashboard-modal-form"
          >
            <div className="dashboard-form-grid">
              <InputField
                label="Nombre / Unidad"
                value={nuevoVehiculo.nombre}
                placeholder="Ej: Minibús Sprinter #01"
                onChange={(e) => setNuevoVehiculo({ ...nuevoVehiculo, nombre: e.target.value })}
                required
              />
              <InputField
                label="Marca / Modelo"
                value={nuevoVehiculo.marca}
                placeholder="Ej: Mercedes-Benz Sprinter"
                onChange={(e) => setNuevoVehiculo({ ...nuevoVehiculo, marca: e.target.value })}
                required
              />
              <InputField
                label="Patente"
                value={nuevoVehiculo.patente}
                placeholder="Ej: AF-123-VY"
                onChange={(e) => setNuevoVehiculo({ ...nuevoVehiculo, patente: e.target.value })}
                required
              />
              <InputField
                label="Capacidad de asientos"
                type="number"
                value={nuevoVehiculo.cantLugares}
                onChange={(e) => setNuevoVehiculo({ ...nuevoVehiculo, cantLugares: e.target.value })}
                required
              />
            </div>
            <div className="dashboard-modal-actions">
              <Button type="button" variant="secondary" onClick={() => setShowVehicleModal(false)}>
                Cancelar
              </Button>
              <Button type="submit">Guardar vehículo</Button>
            </div>
          </form>
        </Modal>
      )}

      {showPassengersModal && selectedTrip && (
        <Modal
          title={`Pasajeros - ${selectedTrip.origenLocalidad} → ${selectedTrip.destinoLocalidad}`}
          onClose={() => setShowPassengersModal(false)}
        >
          <div className="dashboard-modal-body">
            {passengers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No hay pasajeros"
                description="Todavía no hay pasajeros anotados en este viaje."
              />
            ) : (
              <div className="dashboard-passenger-list">
                {passengers.map((p, i) => (
                  <Card key={i} className="dashboard-passenger-item" hover>
                    <div>
                      <div className="dashboard-passenger-name">
                        {p.nombre} {p.apellido}
                      </div>
                      <div className="dashboard-passenger-meta">
                        DNI: {p.dni} · Subida: {p.ubicacionOrigen || selectedTrip.origenLocalidad} → Bajada:{" "}
                        {p.ubicacionDestino || selectedTrip.destinoLocalidad}
                      </div>
                    </div>
                    <Badge variant="success">Confirmado</Badge>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}

      {showEditTripModal && canABM && (
        <Modal
          title={`Editar viaje #${editingTrip.id}`}
          subtitle="Modificá los datos del servicio o reasigná la unidad y el chofer."
          onClose={() => setShowEditTripModal(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const choferId = editingTrip.usuarioEmpresa_id;
                const vehiculoId = editingTrip.medioTransporte_id || vehiculos[0]?.id;
                if (!choferId) {
                  toast.error('Seleccioná un chofer con perfil de chofer');
                  return;
                }
                await viajeService.actualizar(editingTrip.id, {
                  ...editingTrip,
                  usuarioEmpresa_id: parseInt(choferId, 10),
                  medioTransporte_id: parseInt(vehiculoId, 10),
                  precio: parseFloat(editingTrip.precio),
                });
                toast.success('¡Viaje actualizado correctamente!');
                setShowEditTripModal(false);
                fetchData();
              } catch (err) {
                toast.error(err.response?.data?.message || 'Error al actualizar el viaje');
              }
            }}
            className="dashboard-modal-form"
          >
            <div className="dashboard-form-grid">
              <LocationAutocomplete
                id="editar-viaje-origen"
                label="Origen"
                value={editingTrip.origenLocalidad}
                onChange={(value) => setEditingTrip({ ...editingTrip, origenLocalidad: value })}
                required
              />
              <LocationAutocomplete
                id="editar-viaje-destino"
                label="Destino"
                value={editingTrip.destinoLocalidad}
                onChange={(value) => setEditingTrip({ ...editingTrip, destinoLocalidad: value })}
                required
              />
              <InputField
                label="Fecha"
                type="date"
                value={editingTrip.fechaViaje}
                onChange={(e) => setEditingTrip({ ...editingTrip, fechaViaje: e.target.value })}
                required
              />
              <InputField
                label="Horario de salida"
                type="time"
                value={editingTrip.horarioSalida}
                onChange={(e) => setEditingTrip({ ...editingTrip, horarioSalida: e.target.value })}
                required
              />
              <InputField
                label="Precio ($)"
                type="number"
                step="0.01"
                value={editingTrip.precio}
                onChange={(e) => setEditingTrip({ ...editingTrip, precio: e.target.value })}
                required
              />
              <SelectField
                label="Minibús / Vehículo"
                value={editingTrip.medioTransporte_id}
                onChange={(e) => setEditingTrip({ ...editingTrip, medioTransporte_id: e.target.value })}
                required
                placeholder="Seleccionar unidad..."
              >
                {vehiculos.map((veh) => {
                  const label = [veh.nombre, veh.patente].filter(Boolean).join(' - ') || veh.marca || `Unidad #${veh.id}`;
                  return (
                    <option key={veh.id} value={veh.id}>
                      {label}
                    </option>
                  );
                })}
              </SelectField>
              <div className="dashboard-form-grid-full">
                <SelectField
                  label="Chofer asignado"
                  value={editingTrip.usuarioEmpresa_id}
                  onChange={(e) => setEditingTrip({ ...editingTrip, usuarioEmpresa_id: e.target.value })}
                  required
                  placeholder={choferes.length === 0 ? 'No hay choferes disponibles' : 'Seleccionar chofer...'}
                >
                  {choferes.map((ch) => {
                    const chId = getChoferId(ch);
                    const tag = ch.empresaNombre || ch.Empresa?.nombre ? ` (${ch.empresaNombre || ch.Empresa?.nombre})` : '';
                    return (
                      <option key={chId} value={chId}>
                        {getFullName(ch)}{tag}
                      </option>
                    );
                  })}
                </SelectField>
                {choferes.length === 0 && (
                  <p className="dashboard-form-hint" style={{ color: 'var(--vv-warning)', marginTop: '0.25rem', fontSize: '0.85rem' }}>
                    No se encontraron choferes registrados.
                  </p>
                )}
              </div>
            </div>
            <div className="dashboard-modal-actions dashboard-modal-actions--split">
              <Button
                type="button"
                variant="secondary"
                onClick={async () => {
                  if (!window.confirm('¿Seguro que deseas eliminar este viaje? Esta acción no se puede deshacer.')) return;
                  try {
                    await viajeService.eliminar(editingTrip.id);
                    toast.success('Viaje eliminado con éxito');
                    setShowEditTripModal(false);
                    fetchData();
                  } catch (err) {
                    toast.error(err.response?.data?.message || 'No se puede eliminar el viaje porque tiene reservas asociadas.');
                  }
                }}
              >
                <Trash2 size={18} /> Eliminar viaje
              </Button>
              <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                <Button type="button" variant="secondary" onClick={() => setShowEditTripModal(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Guardar cambios</Button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {repeatModal.isOpen && canABM && (
        <Modal
          title={
            repeatModal.mode === 'single'
              ? `Repetir viaje: ${repeatModal.trip?.origenLocalidad} → ${repeatModal.trip?.destinoLocalidad}`
              : `Repetir todos los viajes del día`
          }
          subtitle={
            repeatModal.mode === 'single'
              ? `Duplica este servicio con el mismo horario, unidad y chofer para una nueva fecha.`
              : `Duplica los ${repeatModal.trips.length} servicios del día para la nueva fecha seleccionada.`
          }
          onClose={() => setRepeatModal((prev) => ({ ...prev, isOpen: false }))}
        >
          <div className="dashboard-modal-form">
            <div style={{ marginBottom: '16px', background: '#f8fafc', padding: '14px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700, marginBottom: '8px' }}>
                {repeatModal.mode === 'single' ? 'Viaje a repetir' : `Viajes seleccionados (${repeatModal.trips.length})`}
              </div>
              {repeatModal.mode === 'single' && repeatModal.trip ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ fontWeight: 800, color: 'var(--color-primary)', fontSize: '1.05rem' }}>
                    {repeatModal.trip.origenLocalidad} ➔ {repeatModal.trip.destinoLocalidad}
                  </div>
                  <div style={{ fontSize: '0.88rem', color: '#475569' }}>
                    🕐 Horario: <strong>{formatTime(repeatModal.trip.horarioSalida)} hs</strong> · 💵 Precio: <strong>{formatCurrency(repeatModal.trip.precio)}</strong>
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    📅 Fecha original: <strong>{repeatModal.trip.fechaViaje}</strong>
                  </div>
                </div>
              ) : (
                <div style={{ maxHeight: '160px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {repeatModal.trips.map((t) => (
                    <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', background: '#ffffff', borderRadius: '8px', border: '1px solid #edf2f7', fontSize: '0.85rem' }}>
                      <span><strong>{formatTime(t.horarioSalida)} hs</strong> · {t.origenLocalidad} ➔ {t.destinoLocalidad}</span>
                      <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{formatCurrency(t.precio)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label htmlFor="repeat-target-date" style={{ display: 'block', fontSize: '0.88rem', fontWeight: 700, marginBottom: '6px', color: 'var(--color-text)' }}>
                Fecha destino (por defecto: misma salida la próxima semana)
              </label>
              <input
                id="repeat-target-date"
                type="date"
                value={repeatModal.targetDate}
                onChange={(e) => setRepeatModal((prev) => ({ ...prev, targetDate: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.95rem',
                  fontWeight: 600,
                  outline: 'none',
                }}
                required
              />
              <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Los viajes se crearán con todos los asientos vacíos listos para recibir reservas en la nueva fecha.
              </p>
            </div>

            <div className="dashboard-modal-actions">
              <Button
                variant="secondary"
                type="button"
                onClick={() => setRepeatModal((prev) => ({ ...prev, isOpen: false }))}
                disabled={repeatModal.loading}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleConfirmRepeat}
                loading={repeatModal.loading}
              >
                <Repeat size={16} /> Confirmar y duplicar {repeatModal.mode === 'single' ? 'viaje' : `${repeatModal.trips.length} viajes`}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {recorridoViaje && (
        <Suspense fallback={null}>
          <RouteMapModal viaje={recorridoViaje} onClose={() => setRecorridoViaje(null)} />
        </Suspense>
      )}

      {showReservaDetailModal && selectedReserva && (
        <Modal
          title={`Reserva #${selectedReserva.id}`}
          subtitle="Detalle completo del viaje y pasajeros."
          onClose={() => setShowReservaDetailModal(false)}
          className="dashboard-modal-card--wide"
        >
          <div className="dashboard-modal-body">
            <div className="dashboard-reservation-detail">
              <Card padded>
                <div className="dashboard-reservation-route">
                  <div className="dashboard-reservation-route-header">
                    <div className="dashboard-reservation-route-title">
                      <span>{selectedReserva.Viaje?.origenLocalidad}</span>
                      <ArrowRight size={18} aria-hidden="true" />
                      <span>{selectedReserva.Viaje?.destinoLocalidad}</span>
                    </div>
                    <Badge variant={selectedReserva.eliminado === 'si' ? 'error' : 'success'}>
                      {selectedReserva.eliminado === 'si' ? 'Cancelada' : 'Confirmada'}
                    </Badge>
                  </div>
                  <div className="dashboard-reservation-grid">
                    <div>
                      <span className="dashboard-detail-label">Fecha y hora</span>
                      <b>
                        {selectedReserva.Viaje?.fechaViaje} · {formatTime(selectedReserva.Viaje?.horarioSalida)} hs
                      </b>
                    </div>
                    <div>
                      <span className="dashboard-detail-label">Unidad asignada</span>
                      <b>
                        {selectedReserva.Viaje?.MedioTransporte?.nombre || 'Minibús'} ({selectedReserva.Viaje?.MedioTransporte?.patente || 'S/P'})
                      </b>
                    </div>
                    <div>
                      <span className="dashboard-detail-label">Tarifa unitaria</span>
                      <b className="dashboard-detail-price">{formatCurrency(selectedReserva.Viaje?.precio)}</b>
                    </div>
                  </div>
                </div>
              </Card>

              <h3 className="dashboard-detail-section-title">Datos del titular</h3>
              <Card padded>
                <div className="dashboard-reservation-grid">
                  <div>
                    <span className="dashboard-detail-label">Cliente</span>
                    <b>
                      {selectedReserva.Usuario?.nombre} {selectedReserva.Usuario?.apellido}
                    </b>
                  </div>
                  <div>
                    <span className="dashboard-detail-label">DNI</span>
                    <b>{selectedReserva.Usuario?.dni || 'S/D'}</b>
                  </div>
                  <div>
                    <span className="dashboard-detail-label">Contacto</span>
                    <b>{selectedReserva.Usuario?.telefono || 'Sin teléfono'}</b>
                    <span className="dashboard-detail-sublabel">{selectedReserva.Usuario?.email}</span>
                  </div>
                </div>
              </Card>

              <h3 className="dashboard-detail-section-title">
                Pasajeros registrados ({selectedReserva.Pasajeros?.length || 0})
              </h3>
              {!selectedReserva.Pasajeros || selectedReserva.Pasajeros.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="Sin pasajeros detallados"
                  description="No hay detalle individual de pasajeros cargado en esta reserva."
                />
              ) : (
                <div className="dashboard-passenger-list">
                  {selectedReserva.Pasajeros.map((pasajero, idx) => (
                    <Card key={pasajero.id || idx} className="dashboard-passenger-item" hover>
                      <div className="dashboard-passenger-main">
                        <div className="dashboard-passenger-avatar">{idx + 1}</div>
                        <div>
                          <div className="dashboard-passenger-name">
                            {pasajero.nombre} {pasajero.apellido}
                          </div>
                          <div className="dashboard-passenger-meta">DNI: {pasajero.dni}</div>
                        </div>
                      </div>
                      <div className="dashboard-passenger-stops">
                        <span>Sube: {pasajero.ubicacionOrigen || selectedReserva.Viaje?.origenLocalidad}</span>
                        <span>Baja: {pasajero.ubicacionDestino || selectedReserva.Viaje?.destinoLocalidad}</span>
                      </div>
                    </Card>
                  ))}
                </div>
              )}

              <div className="dashboard-modal-actions">
                <Button onClick={() => setShowReservaDetailModal(false)}>Cerrar detalle</Button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {editingComisionEmpresa && (
        <Modal
          className="dashboard-modal-card--sm"
          title={`Editar Comisión: ${editingComisionEmpresa.nombre}`}
          subtitle="Porcentaje que retiene la plataforma por cada pasaje vendido"
          onClose={() => setEditingComisionEmpresa(null)}
        >
          <div className="dashboard-modal-form">
            <div style={{
              background: 'rgba(37, 99, 235, 0.05)',
              border: '1px solid rgba(37, 99, 235, 0.15)',
              borderRadius: '12px',
              padding: '16px 18px',
              fontSize: 'var(--text-sm)',
              color: 'var(--color-text)',
              lineHeight: 1.5,
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}>
              <span style={{ fontWeight: 600, color: 'var(--color-primary, #2563eb)' }}>
                Tasa actual pactada: {editingComisionEmpresa.comisionPorcentaje}%
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                Al modificar este valor, las nuevas reservas y ventas aplicarán la nueva tasa de comisión de la plataforma.
              </span>
            </div>

            <InputField
              label="Porcentaje de Comisión (%)"
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={nuevaComisionValor}
              onChange={(e) => setNuevaComisionValor(e.target.value)}
              placeholder="Ej: 10"
              hint="Ingresá un porcentaje entre 0 y 100"
            />

            <div className="dashboard-modal-actions">
              <Button variant="secondary" type="button" onClick={() => setEditingComisionEmpresa(null)}>
                Cancelar
              </Button>
              <Button onClick={handleGuardarComision}>
                Guardar Comisión
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {showMpConfigModal && (
        <Modal
          className="dashboard-modal-card--sm"
          title="Vincular Mercado Pago de la Empresa"
          subtitle="Acreditación directa de cobros de pasajes"
          onClose={() => setShowMpConfigModal(false)}
        >
          <div className="dashboard-modal-form">
            <div style={{
              background: 'var(--bg-secondary, #f8fafc)',
              padding: '16px 18px',
              borderRadius: '12px',
              border: '1px solid var(--border-light, #e2e8f0)',
              fontSize: 'var(--text-sm)',
              color: 'var(--text-secondary)',
              lineHeight: 1.5
            }}>
              <p style={{ margin: 0, marginBottom: '8px' }}>
                Para habilitar la vinculación automática con un solo clic, se deben configurar <code>MERCADO_PAGO_CLIENT_ID</code> y <code>MERCADO_PAGO_CLIENT_SECRET</code> en el panel del servidor.
              </p>
              <p style={{ margin: 0 }}>
                Mientras tanto, podés ingresar directamente el <b>Access Token</b> de Mercado Pago de la empresa (sea de prueba <code>TEST-...</code> o producción <code>APP_USR-...</code>).
              </p>
            </div>

            <InputField
              label="Mercado Pago Access Token"
              type="password"
              value={mpManualToken}
              onChange={(e) => setMpManualToken(e.target.value)}
              placeholder="TEST-... o APP_USR-..."
            />

            <div className="dashboard-modal-actions">
              <Button variant="secondary" type="button" onClick={() => setShowMpConfigModal(false)}>
                Cancelar
              </Button>
              <Button onClick={() => handleGuardarManualMpToken(miEmpresa?.id || 1)}>
                Guardar Credenciales
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default DashboardPage;
