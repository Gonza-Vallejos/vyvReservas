import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, useMap, useMapEvents } from 'react-leaflet';
import { X, LocateFixed } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import { geoService } from '../../services/api';
import Button from '../ui/Button';
import './maps.css';

const CORRIENTES = { lat: -27.4692, lng: -58.8306 };
export const OSM_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATRIBUCION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const AlTocar = ({ onTocar }) => {
  useMapEvents({ click: (e) => onTocar({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
};

const Centrar = ({ punto, zoom }) => {
  const mapa = useMap();
  useEffect(() => {
    if (punto) mapa.setView([punto.lat, punto.lng], zoom ?? mapa.getZoom());
  }, [mapa, punto, zoom]);
  return null;
};

/** Modal para marcar un punto en el mapa; devuelve { texto, lat, lng }. */
const MapPickerModal = ({ titulo, inicial, localidad, onCancelar, onElegir }) => {
  const [centro, setCentro] = useState(inicial || null);
  const [punto, setPunto] = useState(inicial || null);
  const [direccion, setDireccion] = useState({ clave: null, texto: '' });

  // Si no hay punto previo, abrir en la localidad del viaje.
  useEffect(() => {
    if (inicial || !localidad) return undefined;
    let activo = true;
    geoService.centroDeLocalidad(localidad)
      .then((res) => { if (activo && res.data?.data) setCentro(res.data.data); })
      .catch(() => {});
    return () => { activo = false; };
  }, [inicial, localidad]);

  const clave = punto ? `${punto.lat.toFixed(5)},${punto.lng.toFixed(5)}` : null;
  useEffect(() => {
    if (!punto) return undefined;
    let activo = true;
    const c = `${punto.lat.toFixed(5)},${punto.lng.toFixed(5)}`;
    geoService.direccionDePunto(punto.lat, punto.lng)
      .then((res) => {
        const d = res.data?.data;
        if (activo) setDireccion({ clave: c, texto: d ? [d.direccion, d.localidad].filter(Boolean).join(', ') : '' });
      })
      .catch(() => { if (activo) setDireccion({ clave: c, texto: '' }); });
    return () => { activo = false; };
  }, [punto]);

  const buscandoDireccion = punto && direccion.clave !== clave;
  const textoPunto = punto ? (direccion.clave === clave && direccion.texto ? direccion.texto : `${punto.lat.toFixed(5)}, ${punto.lng.toFixed(5)}`) : '';

  const miUbicacion = () => {
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCentro(p);
        setPunto(p);
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="vv-map-modal" role="dialog" aria-modal="true" aria-label={`Elegir ${titulo} en el mapa`} onClick={onCancelar}>
      <div className="vv-map-modal__card" onClick={(e) => e.stopPropagation()}>
        <div className="vv-map-modal__head">
          <div>
            <h2 className="vv-map-modal__title">{titulo}</h2>
            <p className="vv-map-modal__subtitle">Tocá el mapa en el lugar exacto{localidad ? ` (${localidad})` : ''}.</p>
          </div>
          <button type="button" className="vv-map-modal__close" onClick={onCancelar} aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="vv-map-modal__map">
          <MapContainer center={[(centro || CORRIENTES).lat, (centro || CORRIENTES).lng]} zoom={inicial ? 17 : 14} style={{ height: '100%', width: '100%' }}>
            <TileLayer url={OSM_TILES} attribution={OSM_ATRIBUCION} />
            <Centrar punto={centro} zoom={inicial ? 17 : 14} />
            <AlTocar onTocar={setPunto} />
            {punto && <CircleMarker center={[punto.lat, punto.lng]} radius={10} pathOptions={{ color: '#fff', weight: 3, fillColor: '#ef4444', fillOpacity: 1 }} />}
          </MapContainer>
        </div>
        <div className="vv-map-modal__foot">
          <div className="vv-map-modal__address">
            {punto ? (buscandoDireccion ? 'Buscando la dirección…' : textoPunto) : 'Todavía no marcaste ningún punto.'}
          </div>
          <div className="vv-map-modal__actions">
            {'geolocation' in navigator && (
              <Button variant="secondary" size="sm" onClick={miUbicacion}><LocateFixed size={16} /> Mi ubicación</Button>
            )}
            <Button variant="secondary" size="sm" onClick={onCancelar}>Cancelar</Button>
            <Button size="sm" disabled={!punto || buscandoDireccion} onClick={() => onElegir({ texto: textoPunto, lat: punto.lat, lng: punto.lng })}>
              Usar este punto
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MapPickerModal;
