import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Polyline, Marker, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import { X, Navigation, Flag, ExternalLink, AlertTriangle, Route } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import { viajeService, mensajeDeError } from '../../services/api';
import { OSM_TILES, OSM_ATRIBUCION } from './MapPickerModal';
import './maps.css';

const iconoParada = (parada) =>
  L.divIcon({
    className: '',
    html: `<span class="vv-route-pin vv-route-pin--${parada.tipo}${parada.aproximado ? ' vv-route-pin--aprox' : ''}">${parada.orden}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

const Encuadrar = ({ puntos }) => {
  const mapa = useMap();
  useEffect(() => {
    if (puntos.length) mapa.fitBounds(L.latLngBounds(puntos), { padding: [40, 40], maxZoom: 16 });
  }, [mapa, puntos]);
  return null;
};

const nombreDe = (p) => `${p.nombre} ${p.apellido}${p.asiento ? ` (asiento ${p.asiento})` : ''}`;

/** Recorrido del viaje: orden de subidas y bajadas en el mapa y en lista. */
const RouteMapModal = ({ viaje, onClose }) => {
  const [estado, setEstado] = useState({ id: null, datos: null, error: null });

  useEffect(() => {
    let activo = true;
    viajeService.obtenerRecorrido(viaje.id)
      .then((res) => { if (activo) setEstado({ id: viaje.id, datos: res.data?.data, error: null }); })
      .catch((err) => { if (activo) setEstado({ id: viaje.id, datos: null, error: mensajeDeError(err, 'No se pudo calcular el recorrido') }); });
    return () => { activo = false; };
  }, [viaje.id]);

  const cargando = estado.id !== viaje.id;
  const datos = estado.datos;
  const linea = useMemo(() => (datos?.trazado?.coordenadas || []).map(([lng, lat]) => [lat, lng]), [datos]);
  const puntos = useMemo(() => {
    const p = (datos?.paradas || []).map((x) => [x.lat, x.lng]);
    return p.length ? p : linea;
  }, [datos, linea]);
  const subidas = (datos?.paradas || []).filter((p) => p.tipo === 'subida');
  const bajadas = (datos?.paradas || []).filter((p) => p.tipo === 'bajada');

  return (
    <div className="vv-map-modal" role="dialog" aria-modal="true" aria-label="Recorrido del viaje" onClick={onClose}>
      <div className="vv-map-modal__card vv-map-modal__card--wide" onClick={(e) => e.stopPropagation()}>
        <div className="vv-map-modal__head">
          <div>
            <h2 className="vv-map-modal__title">Recorrido: {viaje.origenLocalidad} → {viaje.destinoLocalidad}</h2>
            <p className="vv-map-modal__subtitle">
              {viaje.fechaViaje} · {String(viaje.horarioSalida || '').slice(0, 5)} hs
              {datos?.distanciaKm != null && ` · ${datos.distanciaKm} km · ~${datos.duracionMin} min de manejo`}
            </p>
          </div>
          <button type="button" className="vv-map-modal__close" onClick={onClose} aria-label="Cerrar"><X size={20} /></button>
        </div>

        {cargando && <div className="vv-route__state">Calculando el recorrido más corto…</div>}
        {!cargando && estado.error && <div className="vv-route__state vv-route__state--error">{estado.error}</div>}
        {!cargando && datos && datos.paradas.length === 0 && (
          <div className="vv-route__state">Este viaje todavía no tiene pasajeros con reserva.</div>
        )}

        {!cargando && datos && datos.paradas.length > 0 && (
          <div className="vv-route">
            <div className="vv-route__map">
              <MapContainer center={puntos[0]} zoom={13} style={{ height: '100%', width: '100%' }}>
                <TileLayer url={OSM_TILES} attribution={OSM_ATRIBUCION} />
                <Encuadrar puntos={puntos} />
                {linea.length > 1 && <Polyline positions={linea} pathOptions={{ color: '#2563eb', weight: 5, opacity: 0.8 }} />}
                {datos.paradas.map((p) => (
                  <Marker key={`${p.tipo}-${p.orden}`} position={[p.lat, p.lng]} icon={iconoParada(p)}>
                    <Tooltip direction="top" offset={[0, -14]}>
                      <b>{p.orden}. {p.tipo === 'subida' ? 'Sube' : 'Baja'}</b>: {p.pasajeros.map(nombreDe).join(', ')}<br />{p.direccion}
                    </Tooltip>
                  </Marker>
                ))}
              </MapContainer>
            </div>

            <aside className="vv-route__list">
              {datos.optimizacion === 'aproximado' && (
                <p className="vv-route__note">
                  <Route size={14} aria-hidden="true" /> Orden calculado en forma aproximada (por distancia). Con la clave de OpenRouteService se calcula por calles.
                </p>
              )}
              {datos.paradas.some((p) => p.aproximado) && (
                <p className="vv-route__note">
                  <AlertTriangle size={14} aria-hidden="true" /> Las paradas con borde punteado se ubicaron por el texto de la dirección: pueden no ser exactas.
                </p>
              )}

              <h3 className="vv-route__group"><Navigation size={16} aria-hidden="true" /> Subidas en {datos.viaje.origenLocalidad}</h3>
              <ol className="vv-route__stops">
                {subidas.map((p) => (
                  <li key={`s${p.orden}`}>
                    <span className="vv-route-pin vv-route-pin--subida vv-route-pin--small">{p.orden}</span>
                    <div><b>{p.pasajeros.map(nombreDe).join(', ')}</b><small>{p.direccion}</small></div>
                  </li>
                ))}
              </ol>

              <h3 className="vv-route__group"><Flag size={16} aria-hidden="true" /> Bajadas en {datos.viaje.destinoLocalidad}</h3>
              <ol className="vv-route__stops">
                {bajadas.map((p) => (
                  <li key={`b${p.orden}`}>
                    <span className="vv-route-pin vv-route-pin--bajada vv-route-pin--small">{p.orden}</span>
                    <div><b>{p.pasajeros.map(nombreDe).join(', ')}</b><small>{p.direccion}</small></div>
                  </li>
                ))}
              </ol>

              {datos.sinUbicacion.length > 0 && (
                <div className="vv-route__note vv-route__note--warn">
                  <AlertTriangle size={14} aria-hidden="true" /> No se pudo ubicar:
                  <ul>
                    {datos.sinUbicacion.map((s) => (
                      <li key={`${s.id}-${s.tipo}`}>{nombreDe(s)}: {s.tipo} en "{s.direccion}"</li>
                    ))}
                  </ul>
                </div>
              )}

              {datos.enlacesGoogleMaps.length > 0 && (
                <div className="vv-route__links">
                  {datos.enlacesGoogleMaps.map((url, i) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="vv-route__link">
                      <ExternalLink size={14} aria-hidden="true" />
                      {datos.enlacesGoogleMaps.length > 1 ? `Navegar en Google Maps (parte ${i + 1})` : 'Navegar en Google Maps'}
                    </a>
                  ))}
                </div>
              )}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};

export default RouteMapModal;
