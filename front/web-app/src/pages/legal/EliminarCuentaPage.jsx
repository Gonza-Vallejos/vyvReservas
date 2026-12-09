import { Link } from 'react-router-dom';
import LegalLayout from './LegalLayout';
import { LEGAL } from '../../constants/legal';

/** Página pública que explica cómo eliminar la cuenta (la pide Google Play). */
const EliminarCuentaPage = () => (
  <LegalLayout titulo="Eliminar tu cuenta">
    <p>
      Podés eliminar tu cuenta de {LEGAL.marca} y tus datos personales cuando quieras, desde la web o desde la aplicación.
    </p>

    <h2>Desde la web</h2>
    <ol>
      <li><Link to="/login">Iniciá sesión</Link> y entrá a <Link to="/perfil">Mi perfil</Link>.</li>
      <li>Bajá hasta <strong>Eliminar mi cuenta</strong>.</li>
      <li>Ingresá tu contraseña y confirmá.</li>
    </ol>

    <h2>Desde la aplicación</h2>
    <ol>
      <li>Abrí la app e iniciá sesión.</li>
      <li>Entrá a la pestaña <strong>Perfil</strong>.</li>
      <li>Tocá <strong>Eliminar mi cuenta</strong>, ingresá tu contraseña y confirmá.</li>
    </ol>

    <h2>Si no podés entrar a tu cuenta</h2>
    <p>
      Escribinos a <a href={`mailto:${LEGAL.email}?subject=Eliminar%20mi%20cuenta`}>{LEGAL.email}</a> desde el email con el que te
      registraste, con el asunto “Eliminar mi cuenta”. Te respondemos dentro de los 5 días hábiles.
    </p>

    <h2>Qué se elimina</h2>
    <ul>
      <li>Tus datos personales: nombre, apellido, DNI, teléfono, email y usuario.</li>
      <li>Los nombres, DNI y direcciones de los pasajeros que cargaste en tus reservas.</li>
      <li>Tu contraseña y tu sesión: no vas a poder volver a ingresar con esa cuenta.</li>
    </ul>

    <h2>Qué se conserva</h2>
    <p>
      Los registros de reservas y pagos se conservan <strong>sin datos que te identifiquen</strong>, durante el plazo que exigen las normas
      contables y fiscales (hasta 10 años), para la contabilidad de las empresas de transporte.
    </p>

    <h2>Antes de eliminarla</h2>
    <p className="legal-page__nota">
      Si tenés reservas para viajes de hoy o de fechas próximas, primero tenés que cancelarlas o esperar a que se realice el viaje.
      Las cuentas de empresas, choferes y mostrador se dan de baja pidiéndolo a la empresa o escribiéndonos.
    </p>
  </LegalLayout>
);

export default EliminarCuentaPage;
