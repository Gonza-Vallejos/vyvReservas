import { Link, useLocation } from 'react-router-dom';
import { LEGAL } from '../constants/legal';
import '../pages/legal/legal.css';

/** Pie con los enlaces legales (no se muestra dentro de los paneles). */
const SiteFooter = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith('/dashboard') || pathname.startsWith('/chofer')) return null;
  return (
    <footer className="site-footer">
      <nav aria-label="Información legal">
        <Link to="/terminos">Términos y condiciones</Link>
        <Link to="/privacidad">Política de privacidad</Link>
        <Link to="/eliminar-cuenta">Eliminar mi cuenta</Link>
      </nav>
      <div>© {new Date().getFullYear()} {LEGAL.marca}</div>
    </footer>
  );
};

export default SiteFooter;
