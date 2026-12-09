import { User, CreditCard, Navigation, Flag } from 'lucide-react';
import InputField from './ui/InputField';
import AddressAutocomplete from './maps/AddressAutocomplete';

const PassengerForm = ({ passenger, errors = {}, onChange, showAutofill = false, onAutofill, origenLocalidad, destinoLocalidad }) => {
  return (
    <fieldset className="passenger-form">
      <legend className="passenger-form__legend">
        <span className="passenger-form__legend-title">
          Pasajero — Asiento {passenger.seatNumber}
        </span>
        {showAutofill && (
          <button
            type="button"
            className="passenger-form__autofill"
            onClick={onAutofill}
            aria-label="Cargar mis datos de usuario en este pasajero"
          >
            Cargar mis datos
          </button>
        )}
      </legend>

      <div className="passenger-form__grid">
        <InputField
          id={`nombre-${passenger.seatNumber}`}
          label="Nombre"
          placeholder="Ej: Juan"
          value={passenger.nombre}
          onChange={(e) => onChange('nombre', e.target.value)}
          icon={User}
          error={errors.nombre}
          required
          autoComplete="given-name"
        />

        <InputField
          id={`apellido-${passenger.seatNumber}`}
          label="Apellido"
          placeholder="Ej: Pérez"
          value={passenger.apellido}
          onChange={(e) => onChange('apellido', e.target.value)}
          icon={User}
          error={errors.apellido}
          required
          autoComplete="family-name"
        />

        <InputField
          id={`dni-${passenger.seatNumber}`}
          label="DNI"
          type="text"
          inputMode="numeric"
          placeholder="Número de documento"
          value={passenger.dni}
          onChange={(e) => onChange('dni', e.target.value.replace(/\D/g, ''))}
          icon={CreditCard}
          error={errors.dni}
          required
          autoComplete="off"
        />

        <AddressAutocomplete
          id={`subida-${passenger.seatNumber}`}
          label="Punto de subida"
          placeholder={`¿Dónde te buscamos en ${origenLocalidad || 'el origen'}?`}
          value={passenger.ubicacionOrigen}
          coords={passenger.origenCoords}
          localidad={origenLocalidad}
          onChange={({ texto, lat, lng }) => {
            onChange('ubicacionOrigen', texto);
            onChange('origenCoords', lat != null && lng != null ? { lat, lng } : null);
          }}
          icon={Navigation}
          error={errors.ubicacionOrigen}
          required
        />

        <AddressAutocomplete
          id={`bajada-${passenger.seatNumber}`}
          label="Punto de bajada"
          placeholder={`¿Dónde te dejamos en ${destinoLocalidad || 'el destino'}?`}
          value={passenger.ubicacionDestino}
          coords={passenger.destinoCoords}
          localidad={destinoLocalidad}
          onChange={({ texto, lat, lng }) => {
            onChange('ubicacionDestino', texto);
            onChange('destinoCoords', lat != null && lng != null ? { lat, lng } : null);
          }}
          icon={Flag}
          error={errors.ubicacionDestino}
          required
        />
      </div>
    </fieldset>
  );
};

export default PassengerForm;
