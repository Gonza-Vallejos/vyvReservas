import { Link } from 'react-router-dom';
import LegalLayout from './LegalLayout';
import { LEGAL } from '../../constants/legal';

const PrivacidadPage = () => (
  <LegalLayout titulo="Política de privacidad">
    <p className="legal-page__aviso">
      Borrador pendiente de revisión legal. Los datos marcados como [COMPLETAR] deben cargarse antes del lanzamiento.
    </p>

    <h2>1. Quién es el responsable de tus datos</h2>
    <p>
      El responsable de la base de datos es <strong>{LEGAL.razonSocial}</strong>, CUIT {LEGAL.cuit}, con domicilio en {LEGAL.domicilio},
      que opera la plataforma <strong>{LEGAL.marca}</strong> (sitio web y aplicación móvil). Para cualquier consulta sobre tus datos
      escribinos a <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
    </p>
    <p>
      Las empresas de transporte que publican viajes en la plataforma también acceden a los datos de las reservas de sus propios viajes
      para poder prestar el servicio.
    </p>

    <h2>2. Qué datos recolectamos</h2>
    <ul>
      <li><strong>Datos de la cuenta:</strong> nombre, apellido, DNI, teléfono, email, nombre de usuario y contraseña (guardada cifrada; nunca la vemos).</li>
      <li><strong>Datos de los pasajeros de cada reserva:</strong> nombre, apellido, DNI y las direcciones de subida y bajada, con sus coordenadas si las elegís en el mapa o en las sugerencias.</li>
      <li><strong>Datos de pago:</strong> el estado y el monto de cada pago. Los datos de la tarjeta los ingresás directamente en Mercado Pago; nosotros no los recibimos ni los guardamos.</li>
      <li><strong>Datos técnicos:</strong> registros del servidor (dirección IP, fecha y hora, acción realizada) para seguridad y para detectar errores.</li>
    </ul>
    <p>No usamos tu ubicación GPS en segundo plano ni vendemos tus datos. No usamos cookies de publicidad: solo una cookie de sesión necesaria para mantenerte conectado.</p>

    <h2>3. Para qué los usamos</h2>
    <ul>
      <li>Crear y administrar tu cuenta.</li>
      <li>Registrar tus reservas y compartirlas con la empresa que hace el viaje y su chofer (lista de pasajeros y recorrido).</li>
      <li>Procesar los pagos y emitir comprobantes.</li>
      <li>Enviarte emails necesarios del servicio (confirmaciones, recuperación de contraseña).</li>
      <li>Cumplir obligaciones legales y prevenir fraudes.</li>
    </ul>
    <p>La base legal es tu consentimiento, que das al registrarte, y la necesidad de los datos para cumplir el servicio que contratás.</p>

    <h2>4. Con quién los compartimos</h2>
    <ul>
      <li><strong>La empresa de transporte</strong> del viaje que reservás y su chofer.</li>
      <li><strong>Mercado Pago</strong>, para procesar los pagos.</li>
      <li><strong>Proveedores de infraestructura</strong> que alojan la plataforma y la base de datos (Render, Vercel, Supabase) y el servicio de envío de emails.</li>
      <li><strong>Servicios de mapas</strong> (OpenStreetMap / Photon, OSRM, OpenRouteService): reciben únicamente las direcciones o coordenadas para sugerir calles y calcular recorridos, nunca tu nombre ni tus datos personales.</li>
      <li>Autoridades, cuando una ley u orden judicial lo exija.</li>
    </ul>
    <p>Algunos de estos proveedores pueden alojar datos fuera de Argentina. Solo trabajamos con proveedores que se comprometen a proteger la información.</p>

    <h2>5. Cuánto tiempo los guardamos</h2>
    <p>
      Mientras tengas la cuenta activa. Si la eliminás, borramos tus datos personales y los de los pasajeros de tus reservas; conservamos
      solo los registros de reservas y pagos sin datos que te identifiquen, durante el plazo que exigen las normas contables y fiscales.
    </p>

    <h2>6. Tus derechos</h2>
    <p>
      Según la Ley 25.326 de Protección de Datos Personales podés pedir acceso, rectificación, actualización y supresión de tus datos.
      Podés editar tus datos desde <Link to="/perfil">tu perfil</Link>, eliminar tu cuenta siguiendo los pasos de{' '}
      <Link to="/eliminar-cuenta">esta página</Link>, o escribirnos a <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
      Respondemos los pedidos de acceso dentro de los 10 días corridos y los de rectificación o supresión dentro de los 5 días hábiles.
    </p>
    <p className="legal-page__nota">
      La Agencia de Acceso a la Información Pública (AAIP), en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución
      de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas
      vigentes en materia de protección de datos personales.
    </p>

    <h2>7. Seguridad</h2>
    <p>
      Usamos conexiones cifradas (HTTPS), contraseñas cifradas, sesiones con vencimiento y acceso restringido por perfil. Ningún sistema es
      100% invulnerable; si detectamos un incidente que afecte tus datos te lo vamos a informar.
    </p>

    <h2>8. Menores de edad</h2>
    <p>La cuenta debe crearla una persona mayor de 18 años. Los datos de pasajeros menores los carga el adulto que hace la reserva.</p>

    <h2>9. Cambios</h2>
    <p>Si cambiamos esta política te lo vamos a avisar en la plataforma antes de que entre en vigencia, y te pediremos que la aceptes de nuevo cuando el cambio sea importante.</p>
  </LegalLayout>
);

export default PrivacidadPage;
