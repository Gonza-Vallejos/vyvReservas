import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { MapPin, Map as MapIcon, CheckCircle2 } from 'lucide-react';
import InputField from '../ui/InputField';
import { geoService } from '../../services/api';
import './maps.css';

const MapPickerModal = lazy(() => import('./MapPickerModal'));

/**
 * Campo de dirección: sugiere calles mientras se escribe y permite elegir el punto en el mapa.
 *
 * `value` es el texto; `coords` ({lat,lng} o null) el punto elegido. Escribir a mano borra
 * el punto (la dirección cambió); elegir una sugerencia o un punto del mapa lo completa.
 * `localidad` orienta las sugerencias y es donde abre el mapa.
 */
const AddressAutocomplete = ({ id, label, icon = MapPin, value, coords, localidad, onChange, error, placeholder, required }) => {
  const [abierto, setAbierto] = useState(false);
  const [resultado, setResultado] = useState({ texto: '', items: [], error: null });
  const [mapa, setMapa] = useState(false);
  const contenedor = useRef(null);

  const texto = String(value || '').trim();
  const debeBuscar = abierto && !coords && texto.length >= 3;
  const cargando = debeBuscar && resultado.texto !== texto;

  useEffect(() => {
    if (!debeBuscar) return undefined;
    const controlador = new AbortController();
    const espera = setTimeout(() => {
      geoService.buscar(texto, localidad, { signal: controlador.signal })
        .then((res) => setResultado({ texto, items: res.data?.data || [], error: null }))
        .catch((err) => {
          if (controlador.signal.aborted) return;
          setResultado({ texto, items: [], error: err.response?.status === 503 ? 'Sugerencias no disponibles: podés escribir la dirección o elegirla en el mapa.' : null });
        });
    }, 350);
    return () => { clearTimeout(espera); controlador.abort(); };
  }, [debeBuscar, texto, localidad]);

  useEffect(() => {
    const cerrar = (e) => { if (contenedor.current && !contenedor.current.contains(e.target)) setAbierto(false); };
    document.addEventListener('mousedown', cerrar);
    return () => document.removeEventListener('mousedown', cerrar);
  }, []);

  const sugerencias = debeBuscar && resultado.texto === texto ? resultado.items : [];
  const elegir = (s) => {
    onChange({ texto: s.detalle ? `${s.direccion}, ${s.localidad || s.detalle}` : s.direccion, lat: s.lat, lng: s.lng });
    setAbierto(false);
  };

  const ayuda = coords
    ? 'Ubicación marcada en el mapa'
    : cargando ? 'Buscando direcciones…'
      : resultado.error && debeBuscar ? resultado.error
        : 'Escribí calle y número, o elegila en el mapa';

  return (
    <div ref={contenedor} className="vv-address">
      <InputField
        id={id}
        label={label}
        value={value}
        onChange={(e) => { onChange({ texto: e.target.value, lat: null, lng: null }); setAbierto(true); }}
        onFocus={() => setAbierto(true)}
        onKeyDown={(e) => { if (e.key === 'Escape') setAbierto(false); }}
        placeholder={placeholder}
        icon={icon}
        error={error}
        helper={ayuda}
        required={required}
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={sugerencias.length > 0}
        rightElement={coords ? <CheckCircle2 size={18} className="vv-address__ok" aria-label="Ubicación confirmada" /> : null}
      />
      <button type="button" className="vv-address__map-btn" onClick={() => { setAbierto(false); setMapa(true); }}>
        <MapIcon size={14} aria-hidden="true" /> Elegir en el mapa
      </button>

      {sugerencias.length > 0 && (
        <ul className="vv-search-form__suggestions vv-address__list" role="listbox" aria-label={`Sugerencias para ${label}`}>
          {sugerencias.map((s) => (
            <li key={`${s.lat},${s.lng},${s.direccion}`} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected="false"
                className="vv-search-form__suggestion"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegir(s)}
              >
                <span className="vv-search-form__suggestion-icon" aria-hidden="true"><MapPin size={16} /></span>
                <span className="vv-address__option">
                  <b>{s.direccion}</b>
                  {s.detalle && <small>{s.detalle}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {mapa && (
        <Suspense fallback={null}>
          <MapPickerModal
            titulo={label}
            inicial={coords}
            localidad={localidad}
            onCancelar={() => setMapa(false)}
            onElegir={(punto) => { onChange(punto); setMapa(false); }}
          />
        </Suspense>
      )}
    </div>
  );
};

export default AddressAutocomplete;
