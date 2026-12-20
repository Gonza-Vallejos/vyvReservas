import { useState, useEffect, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import { Bus, LogOut, Menu, X, ArrowRight, ShieldCheck, UserRound, Ticket, Home as HomeIcon, Building2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Toaster, toast } from 'react-hot-toast';
import SearchForm from './components/SearchForm';
import TripCard from './components/TripCard';
import DateSelectorBar from './components/DateSelectorBar';
import EmptyState from './components/ui/EmptyState';
import BookingPage from './pages/BookingPage';
import BookingConfirmationPage from './pages/BookingConfirmationPage';
import PagoExitosoPage from './pages/PagoExitosoPage';
import PagoFallidoPage from './pages/PagoFallidoPage';
import TripDetailPage from './pages/TripDetailPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import ChoferDashboardPage from './pages/ChoferDashboardPage';
import MyReservationsPage from './pages/MyReservationsPage';
import ProfilePage from './pages/ProfilePage';
import NotificationsPage from './pages/NotificationsPage';
import NotificationBell, { PushMessagesListener } from './components/NotificationBell';
import PrivacidadPage from './pages/legal/PrivacidadPage';
import TerminosPage from './pages/legal/TerminosPage';
import EliminarCuentaPage from './pages/legal/EliminarCuentaPage';
import SiteFooter from './components/SiteFooter';
import MinibusLoader from './components/MinibusLoader';
import { viajeService } from './services/api';
import { PROFILES } from './constants/profiles';
import { RouteMetadataWatcher } from './hooks/useSEO';
import logoVyV from './assets/Logotipo V&V Reservas con carretera.png';
import './index.css';

const Home = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const resultsRef = useRef(null);

  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchParams, setSearchParams] = useState({
    origen: '',
    destino: '',
    fecha: new Date().toISOString().split('T')[0]
  });

  // Si el usuario es Dueño (5), Administrador (1) o Mostrador (3), debe ir directo a su Panel
  useEffect(() => {
    if (authLoading) return;
    if (user) {
      const perfilId = Number(user.perfil_id ?? user.perfilId);
      if (perfilId === PROFILES.ADMINISTRADOR || perfilId === PROFILES.EMPRESA || perfilId === PROFILES.MOSTRADOR) {
        navigate('/dashboard', { replace: true });
      } else if (perfilId === PROFILES.CHOFER) {
        navigate('/chofer', { replace: true });
      }
    }
  }, [user, authLoading, navigate]);

  // Scroll to results when search completes
  useEffect(() => {
    if (searched && !loading && resultsRef.current) {
      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  }, [searched, loading]);

  const ejecutarBusqueda = async (origen, destino, fecha) => {
    setLoading(true);
    setSearched(true);
    try {
      const response = await viajeService.listarDisponibles(origen, destino, fecha);
      const result = response.data;
      const tripsArray = result.data || result;

      if (Array.isArray(tripsArray)) {
        setTrips(tripsArray);
      } else {
        setTrips([]);
      }
    } catch {
      toast.error('Error al conectar con el servidor');
      setTrips([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (criteria) => {
    const fechaSeleccionada = criteria.fecha || new Date().toISOString().split('T')[0];
    const nuevosParams = {
      origen: criteria.origen,
      destino: criteria.destino,
      fecha: fechaSeleccionada
    };
    setSearchParams(nuevosParams);
    ejecutarBusqueda(nuevosParams.origen, nuevosParams.destino, nuevosParams.fecha);
  };

  const handleDateChange = (nuevaFecha) => {
    setSearchParams(prev => ({ ...prev, fecha: nuevaFecha }));
    ejecutarBusqueda(searchParams.origen, searchParams.destino, nuevaFecha);
  };

  return (
    <div className="animate-fade-in">
      <section className="home-hero">
        <div className="container">
          <div className="home-hero__badge">🚍 Viajá seguro, viajá feliz</div>
          <h1 className="home-hero__title">
            Reservá tu próximo viaje <br />
            <span className="home-hero__title-accent">en un clic.</span>
          </h1>
          <p className="home-hero__subtitle">
            Encontrá pasajes de minibus entre localidades de la región de forma rápida, segura y sin complicaciones.
          </p>
          <div className="home-search-wrapper">
            <SearchForm onSearch={handleSearch} isLoading={loading} />
          </div>
        </div>
      </section>

      {searched && (
        <section ref={resultsRef} className="container home-results animate-fade-in">
          <DateSelectorBar
            selectedDate={searchParams.fecha}
            onSelectDate={handleDateChange}
          />

          <div className="home-results__header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <h2 className="home-results__title">
                {loading ? 'Consultando salidas...' : `${trips.length} ${trips.length === 1 ? 'servicio encontrado' : 'servicios encontrados'}`}
              </h2>
              {!loading && trips.length > 0 && <span className="status-dot" aria-hidden="true" />}
            </div>
            <span className="home-results__route">
              {searchParams.origen} ➔ {searchParams.destino}
            </span>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '80px 20px', color: 'var(--text-muted)' }}>
              <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>Buscando salidas disponibles...</div>
            </div>
          ) : trips.length === 0 ? (
            <EmptyState
              title="No encontramos servicios para esa fecha"
              description="Te sugerimos buscar en fechas anteriores o posteriores usando la barra de días. También podés cambiar el origen o destino."
              action={{
                label: 'Volver a buscar',
                onClick: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
              }}
            />
          ) : (
            <div className="home-results__grid">
              {trips.map(trip => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  onSelect={(t) => {
                    if (!user) {
                      toast.error('Iniciá sesión para ver los detalles del viaje');
                      navigate('/login', { state: { from: `/viaje/${t.id}` } });
                    } else {
                      navigate(`/viaje/${t.id}`);
                    }
                  }}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

const Navbar = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDashboardSidebarOpen, setIsDashboardSidebarOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const isDashboard = location.pathname.startsWith('/dashboard');

  useEffect(() => {
    const handleSidebarChange = (e) => {
      setIsDashboardSidebarOpen(!!e.detail?.open);
    };
    window.addEventListener('vv-dashboard-sidebar-changed', handleSidebarChange);
    return () => window.removeEventListener('vv-dashboard-sidebar-changed', handleSidebarChange);
  }, []);

  useEffect(() => {
    setIsMenuOpen(false);
    setIsDashboardSidebarOpen(false);
  }, [location.pathname]);

  const handleHamburgerClick = () => {
    if (isDashboard) {
      window.dispatchEvent(new CustomEvent('vv-toggle-dashboard-menu'));
    } else {
      setIsMenuOpen(prev => !prev);
    }
  };

  const handleLogout = () => {
    logout();
    toast.success('Sesión cerrada');
    navigate('/');
    setIsMenuOpen(false);
  };

  const perfilId = Number(user?.perfil_id ?? user?.perfilId);
  const canViewMyReservations = user && [PROFILES.CLIENTE, PROFILES.MOSTRADOR].includes(perfilId);
  const canViewDashboard = user && [PROFILES.ADMINISTRADOR, PROFILES.EMPRESA, PROFILES.MOSTRADOR].includes(perfilId);
  const isChofer = user && perfilId === PROFILES.CHOFER;

  const currentMenuOpen = isDashboard ? isDashboardSidebarOpen : isMenuOpen;

  return (
    <nav className={`site-navbar ${isMenuOpen ? 'site-navbar--menu-open' : ''}`} aria-label="Navegación principal">
      <div className="site-navbar__inner">
        <div className="site-navbar__brand">
          <button 
            type="button"
            onClick={handleHamburgerClick} 
            className={`site-navbar__menu mobile-only ${currentMenuOpen ? 'site-navbar__menu--active' : ''}`} 
            aria-label={currentMenuOpen ? 'Cerrar menú' : 'Abrir menú'} 
            aria-expanded={currentMenuOpen}
          >
            {currentMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          <Link to="/" className="site-navbar__logo" aria-label="V&V Reservas, ir al inicio">
            <img src={logoVyV} alt="V&V Reservas" className="site-navbar__logo-img" />
          </Link>
          {user && (
            <div className="site-navbar__greeting-badge mobile-only">
              <span className="site-navbar__greeting-wave" aria-hidden="true">👋</span>
              <span className="site-navbar__greeting-text">
                Hola, <strong>{user.nombre}</strong>
              </span>
            </div>
          )}
        </div>

        <div className="site-navbar__desktop desktop-only">
          <Link to="/" className="site-navbar__link">Inicio</Link>
          {user ? (
            <>
              {canViewMyReservations && <Link to="/mis-reservas" className="site-navbar__link">Mis Reservas</Link>}
              {canViewDashboard && (
                <Link to="/dashboard" className="site-navbar__panel"><ShieldCheck size={17} /> Panel</Link>
              )}
              {isChofer && (
                <Link to="/chofer" className="site-navbar__panel site-navbar__panel--driver"><Bus size={17} /> Panel Chofer</Link>
              )}

              <NotificationBell />

              <Link to="/perfil" className="site-navbar__user" aria-label="Mi perfil">
                <span className="site-navbar__avatar">{user?.nombre?.charAt(0).toUpperCase()}</span>
                <span>{user?.nombre}</span>
              </Link>

              <button onClick={handleLogout} className="site-navbar__logout" aria-label="Cerrar sesión"><LogOut size={18} /></button>
            </>
          ) : (
            <Link to="/login" className="site-navbar__login">Ingresar <ArrowRight size={17} /></Link>
          )}
        </div>

        {/* Móvil a la derecha: avatar si está logueado o botón Ingresar */}
        {user ? (
          <div className="site-navbar__mobile-actions mobile-only">
            <NotificationBell />
            <Link to="/perfil" className="site-navbar__user-mobile" aria-label="Mi perfil">
              <span className="site-navbar__avatar">{user?.nombre?.charAt(0).toUpperCase()}</span>
            </Link>
          </div>
        ) : (
          <Link to="/login" className="site-navbar__login-mobile mobile-only" aria-label="Ingresar">
            <ArrowRight size={18} />
          </Link>
        )}
      </div>

      {isMenuOpen && (
        <div className="site-navbar__mobile animate-fade-in">
          <div className="site-navbar__mobile-header">
            <div>
              <span className="site-navbar__mobile-kicker">Navegación</span>
              <strong>Menú principal</strong>
            </div>
            <button
              type="button"
              className="site-navbar__mobile-close"
              onClick={() => setIsMenuOpen(false)}
              aria-label="Cerrar menú"
            >
              <X size={22} />
            </button>
          </div>

          {user ? (
            <>
              <div className="site-navbar__mobile-user">
                <span className="site-navbar__avatar">{user?.nombre?.charAt(0).toUpperCase()}</span>
                <div>
                  <div style={{ fontSize: '11px', color: 'var(--color-primary)', fontWeight: 700, letterSpacing: '0.03em' }}>
                    👋 ¡Hola, {user?.nombre}!
                  </div>
                  <strong>{user?.nombre} {user?.apellido}</strong>
                  <span>{perfilId === PROFILES.EMPRESA ? 'Empresa' : perfilId === PROFILES.CHOFER ? 'Chofer' : perfilId === PROFILES.ADMINISTRADOR ? 'Super administrador' : 'Cuenta personal'}</span>
                </div>
              </div>

              <nav className="site-navbar__mobile-links" aria-label="Opciones de usuario">
                <Link to="/" onClick={() => setIsMenuOpen(false)} className="site-navbar__mobile-link">
                  <HomeIcon size={19} /> <span>Inicio</span>
                </Link>
              {canViewDashboard && (
                <Link to="/dashboard" onClick={() => setIsMenuOpen(false)} className="site-navbar__mobile-link site-navbar__mobile-link--accent">
                  <Building2 size={19} /> <span>Panel de gestión</span>
                </Link>
              )}
              {isChofer && (
                <Link to="/chofer" onClick={() => setIsMenuOpen(false)} className="site-navbar__mobile-link site-navbar__mobile-link--accent">
                  <Bus size={19} /> <span>Panel de chofer</span>
                </Link>
              )}
              <Link to="/perfil" onClick={() => setIsMenuOpen(false)} className="site-navbar__mobile-link">
                <UserRound size={19} /> <span>Mi perfil</span>
              </Link>
              {canViewMyReservations && (
                <Link to="/mis-reservas" onClick={() => setIsMenuOpen(false)} className="site-navbar__mobile-link">
                  <Ticket size={19} /> <span>Mis reservas</span>
                </Link>
              )}
              </nav>
              <button onClick={handleLogout} className="site-navbar__mobile-logout">
                <LogOut size={19} /> Cerrar sesión
              </button>
            </>
          ) : (
            <nav className="site-navbar__mobile-links" aria-label="Opciones de navegación">
              <Link to="/" onClick={() => setIsMenuOpen(false)} className="site-navbar__mobile-link">
                <HomeIcon size={19} /> <span>Inicio</span>
              </Link>
              <Link to="/login" onClick={() => setIsMenuOpen(false)} className="site-navbar__mobile-link site-navbar__mobile-link--accent">
                <ArrowRight size={19} /> <span>Ingresar a mi cuenta</span>
              </Link>
            </nav>
          )}
        </div>
      )}
    </nav>
  );
};

function App() {
  const [initialLoading, setInitialLoading] = useState(true);

  return (
    <AuthProvider>
      {initialLoading && <MinibusLoader onFinish={() => setInitialLoading(false)} />}
      <Router>
        <RouteMetadataWatcher />
        <PushMessagesListener />
        <Toaster position="top-center" limit={1} />
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
          <Navbar />
          <main style={{ flex: 1 }}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/viaje/:id" element={<TripDetailPage />} />
              <Route path="/reservar/:id" element={<BookingPage />} />
              <Route path="/confirmacion/:reservaId" element={<BookingConfirmationPage />} />
              <Route path="/pagos/exitoso" element={<PagoExitosoPage />} />
              <Route path="/pagos/fallido" element={<PagoFallidoPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/chofer" element={<ChoferDashboardPage />} />
              <Route path="/mis-reservas" element={<MyReservationsPage />} />
              <Route path="/perfil" element={<ProfilePage />} />
              <Route path="/notificaciones" element={<NotificationsPage />} />
              <Route path="/privacidad" element={<PrivacidadPage />} />
              <Route path="/terminos" element={<TerminosPage />} />
              <Route path="/eliminar-cuenta" element={<EliminarCuentaPage />} />
            </Routes>
          </main>
          <SiteFooter />
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
