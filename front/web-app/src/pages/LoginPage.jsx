import { useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authService, mensajeDeError } from '../services/api';
import {
  User as UserIcon,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Mail,
} from 'lucide-react';
import toast from 'react-hot-toast';

import AuthLayout from '../components/auth/AuthLayout';
import Card from '../components/ui/Card';
import InputField from '../components/ui/InputField';
import Button from '../components/ui/Button';
import { PROFILES, getProfileId } from '../constants/profiles';

const LoginPage = () => {
  const [form, setForm] = useState({ usuario: '', contrasenia: '' });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  // Cuenta sin verificar: se ofrece reenviar el email de verificación.
  const [sinVerificar, setSinVerificar] = useState(false);
  const [emailReenvio, setEmailReenvio] = useState('');
  const [reenviando, setReenviando] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validate = () => {
    const next = {};
    if (!form.usuario.trim()) {
      next.usuario = 'Ingresá tu usuario';
    }
    if (!form.contrasenia) {
      next.contrasenia = 'Ingresá tu contraseña';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSinVerificar(false);

    setLoading(true);
    try {
      const response = await authService.login(form.usuario, form.contrasenia);
      const { success, data } = response.data;
      if (success && data) {
        login(data.usuario);
        toast.success('¡Bienvenido!');
        const perfilId = Number(
          data.usuario?.perfil_id ?? 
          data.usuario?.perfilId ?? 
          getProfileId(data.usuario?.perfil)
        );

        // Si venía redirigido de un viaje o reserva específica, volver allí
        if (from) {
          navigate(from, { replace: true });
        } else if ([PROFILES.ADMINISTRADOR, PROFILES.EMPRESA, PROFILES.MOSTRADOR].includes(perfilId)) {
          navigate('/dashboard');
        } else if (perfilId === PROFILES.CHOFER) {
          navigate('/chofer');
        } else {
          navigate('/');
        }
      } else {
        toast.error(response.data.message || 'No pudimos iniciar sesión');
      }
    } catch (error) {
      if (error.response?.data?.code === 'EMAIL_NOT_VERIFIED') setSinVerificar(true);
      toast.error(mensajeDeError(error, 'Usuario o contraseña incorrectos'));
    } finally {
      setLoading(false);
    }
  };

  const handleReenviar = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(emailReenvio.trim())) {
      toast.error('Ingresá un email válido');
      return;
    }
    setReenviando(true);
    try {
      const res = await authService.reenviarVerificacion(emailReenvio.trim());
      toast.success(res.data?.message || 'Si la cuenta existe, te enviamos un nuevo enlace.');
      setSinVerificar(false);
    } catch (error) {
      toast.error(mensajeDeError(error, 'No pudimos reenviar el email. Probá más tarde.'));
    } finally {
      setReenviando(false);
    }
  };

  const passwordToggle = (
    <button
      type="button"
      className="auth-password-toggle"
      onClick={() => setShowPassword((prev) => !prev)}
      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
      aria-pressed={showPassword}
    >
      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  );

  return (
    <AuthLayout>
      <Card className="auth-card animate-fade-in">
        <header className="auth-header">
          <div className="auth-logo">
            <Lock size={24} aria-hidden="true" />
          </div>
            <h2 className="auth-title">Ingresá a tu espacio V&V</h2>
            <p className="auth-subtitle">Reservá tu viaje o gestioná la operación de tu empresa.</p>
        </header>

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          <InputField
            id="usuario"
            name="usuario"
            label="Usuario"
            type="text"
            value={form.usuario}
            onChange={handleChange}
            placeholder="Ej: gonzalo123"
            icon={UserIcon}
            error={errors.usuario}
            required
            autoComplete="username"
          />

          <InputField
            id="contrasenia"
            name="contrasenia"
            label="Contraseña"
            type={showPassword ? 'text' : 'password'}
            value={form.contrasenia}
            onChange={handleChange}
            placeholder="••••••••"
            icon={Lock}
            rightElement={passwordToggle}
            error={errors.contrasenia}
            required
            autoComplete="current-password"
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={loading}
            className="auth-submit"
          >
            {loading ? (
              'Ingresando...'
            ) : (
              <>
                Ingresar a mi cuenta
                <ArrowRight size={20} aria-hidden="true" />
              </>
            )}
          </Button>
        </form>

        {sinVerificar && (
          <form onSubmit={handleReenviar} className="auth-form" noValidate role="region" aria-label="Reenviar verificación">
            <p className="auth-subtitle">
              Tu cuenta todavía no está verificada. Revisá tu correo o pedí un nuevo enlace:
            </p>
            <InputField
              id="emailReenvio"
              name="emailReenvio"
              label="Email de la cuenta"
              type="email"
              value={emailReenvio}
              onChange={(e) => setEmailReenvio(e.target.value)}
              placeholder="tu@email.com"
              icon={Mail}
              autoComplete="email"
            />
            <Button type="submit" variant="secondary" loading={reenviando}>
              Reenviar email de verificación
            </Button>
          </form>
        )}

        <div className="auth-divider" aria-hidden="true">
          <span>o</span>
        </div>

        <p className="auth-footer">
          ¿Eres nuevo por aquí?
          <Link to="/register" state={{ from }} className="auth-link">
            Crea una cuenta gratis
          </Link>
        </p>
      </Card>
    </AuthLayout>
  );
};

export default LoginPage;
