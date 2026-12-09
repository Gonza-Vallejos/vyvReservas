import { Link } from 'react-router-dom';
import LegalLayout from './LegalLayout';
import { LEGAL } from '../../constants/legal';

const TerminosPage = () => (
  <LegalLayout titulo="Términos y condiciones">
    <p className="legal-page__aviso">
      Borrador pendiente de revisión legal. Los datos marcados como [COMPLETAR] deben cargarse antes del lanzamiento.
    </p>

    <h2>1. Qué es {LEGAL.marca}</h2>
    <p>
      {LEGAL.marca} es una plataforma operada por {LEGAL.razonSocial} (CUIT {LEGAL.cuit}, domicilio {LEGAL.domicilio}) que permite
      reservar y pagar lugares en viajes de minibús ofrecidos por empresas de transporte. El transporte lo presta la empresa que publica
      el viaje, que es responsable de la prestación, de sus vehículos, choferes, seguros y habilitaciones.
    </p>

    <h2>2. Aceptación</h2>
    <p>
      Al crear una cuenta aceptás estos términos y la <Link to="/privacidad">política de privacidad</Link>. Si no estás de acuerdo, no uses la
      plataforma. Tenés que ser mayor de 18 años para registrarte.
    </p>

    <h2>3. Tu cuenta</h2>
    <ul>
      <li>Los datos que cargás tienen que ser verdaderos y estar actualizados.</li>
      <li>Sos responsable de cuidar tu contraseña y de lo que se haga con tu cuenta.</li>
      <li>Podés <Link to="/eliminar-cuenta">eliminar tu cuenta</Link> cuando quieras.</li>
      <li>Podemos suspender cuentas que se usen para fraude, reservas falsas o que incumplan estos términos.</li>
    </ul>

    <h2>4. Reservas</h2>
    <ul>
      <li>La reserva queda confirmada cuando la plataforma la registra y, si corresponde, cuando el pago se acredita.</li>
      <li>Tenés que cargar correctamente los datos de cada pasajero y las direcciones de subida y bajada.</li>
      <li>Los pasajeros deben presentarse en el lugar y horario indicados y llevar su documento.</li>
      <li>Horarios y recorridos son estimados y pueden variar por tránsito, clima u otras causas ajenas a la empresa.</li>
    </ul>

    <h2>5. Precios y pagos</h2>
    <p>
      Los precios se muestran en pesos argentinos con impuestos incluidos. Los pagos en línea se procesan con Mercado Pago y quedan sujetos
      también a sus condiciones. También podés pagar en el mostrador de la empresa cuando esté disponible.
    </p>

    <h2>6. Cancelaciones, arrepentimiento y reembolsos</h2>
    <p>
      [COMPLETAR con la política de cada empresa o una general: hasta cuándo se puede cancelar, qué se reintegra y en qué plazo.]
      En las contrataciones a distancia rige el derecho de revocación del artículo 34 de la Ley 24.240 de Defensa del Consumidor, con las
      excepciones que establece la normativa para servicios de transporte con fecha determinada.
    </p>
    <p>
      Si la empresa cancela el viaje, tenés derecho al reintegro total de lo pagado.
    </p>

    <h2>7. Responsabilidad</h2>
    <p>
      {LEGAL.marca} actúa como intermediario tecnológico entre vos y la empresa de transporte. Hacemos lo posible para que la plataforma
      funcione sin interrupciones, pero puede haber cortes por mantenimiento o fallas de terceros. Nada de lo aquí dispuesto limita los
      derechos que te reconoce la Ley de Defensa del Consumidor.
    </p>

    <h2>8. Uso permitido</h2>
    <p>
      No está permitido usar la plataforma para fines ilícitos, intentar acceder a cuentas o datos ajenos, interferir con su funcionamiento
      o copiar su contenido de forma automatizada.
    </p>

    <h2>9. Cambios</h2>
    <p>Podemos modificar estos términos. Te avisaremos antes de que los cambios entren en vigencia y, si son importantes, te pediremos aceptarlos de nuevo.</p>

    <h2>10. Ley aplicable y reclamos</h2>
    <p>
      Se aplican las leyes de la República Argentina. Podés hacer reclamos a <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a> o ante la
      autoridad de Defensa del Consumidor de tu jurisdicción. Para cualquier controversia son competentes los {LEGAL.jurisdiccion}, sin
      perjuicio de los derechos del consumidor a elegir el tribunal de su domicilio.
    </p>
  </LegalLayout>
);

export default TerminosPage;
