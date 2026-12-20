/**
 * Custom error classes for the application
 * Provides better error tracking and classification
 */

class AppError extends Error {
  constructor(message, status = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      success: false,
      message: this.message,
      code: this.code,
      status: this.status
    };
  }
}

class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, 400, 'VALIDATION_ERROR');
    this.details = details;
  }

  toJSON() {
    return {
      ...super.toJSON(),
      details: this.details
    };
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'No autenticado') {
    super(message, 401, 'AUTHENTICATION_ERROR');
  }
}

class AuthorizationError extends AppError {
  constructor(message = 'No autorizado') {
    super(message, 403, 'AUTHORIZATION_ERROR');
  }
}

class NotFoundError extends AppError {
  constructor(resource = 'Recurso') {
    super(`${resource} no encontrado`, 404, 'NOT_FOUND');
  }
}

class ConflictError extends AppError {
  constructor(message = 'Conflicto de datos', code = 'CONFLICT', details = null) {
    super(message, 409, code);
    this.details = details;
  }
}

class SeatAlreadyTakenError extends ConflictError {
  constructor(message = 'El asiento seleccionado ya fue reservado por otro usuario', asientosEnConflicto = []) {
    super(message, 'SEAT_ALREADY_TAKEN', { asientosEnConflicto });
    this.name = 'SeatAlreadyTakenError';
    this.asientosEnConflicto = asientosEnConflicto;
  }
}

class NoAvailabilityError extends AppError {
  constructor(message = 'No hay disponibilidad') {
    super(message, 422, 'NO_AVAILABILITY');
  }
}

/**
 * Un pasajero (por DNI) ya tiene lugar en ese viaje, en otra reserva activa.
 * 400 y no 409: la web trata los 409 como "asiento ocupado" y vuelve a elegir asientos.
 */
class PasajeroYaEnViajeError extends AppError {
  constructor(dnis = []) {
    const lista = dnis.map((d) => Number(d).toLocaleString('es-AR'));
    const message = lista.length === 1
      ? `El pasajero con DNI ${lista[0]} ya tiene un lugar en este viaje. Una misma persona no puede viajar dos veces en el mismo viaje.`
      : `Los pasajeros con DNI ${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]} ya tienen un lugar en este viaje. Una misma persona no puede viajar dos veces en el mismo viaje.`;
    super(message, 400, 'PASAJERO_YA_EN_VIAJE');
    this.dnis = dnis.map(Number);
  }

  toJSON() {
    return { ...super.toJSON(), dnis: this.dnis };
  }
}

class ExternalServiceError extends AppError {
  constructor(service = 'Servicio externo') {
    super(`Error en ${service}`, 502, 'EXTERNAL_SERVICE_ERROR');
  }
}

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  SeatAlreadyTakenError,
  NoAvailabilityError,
  PasajeroYaEnViajeError,
  ExternalServiceError
};
