import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, XCircle, DollarSign, RefreshCw, ChevronLeft, ChevronRight, CreditCard } from 'lucide-react';
import Card from '../ui/Card';
import Badge from '../ui/Badge';
import EmptyState from '../ui/EmptyState';
import InteractiveChart from '../InteractiveChart';
import { pagoService, mensajeDeError } from '../../services/api';

/**
 * Pagos y cobros: pagos online (Mercado Pago) y cobros de mostrador en un solo listado,
 * filtrable por período, estado y medio. El admin ve todas las empresas (o la elegida
 * en el filtro del panel); el dueño de una empresa ve solo lo suyo (lo fuerza la API).
 */

const POR_PAGINA = 25;

const PERIODOS = [
  { id: 'hoy', label: 'Hoy' },
  { id: '7d', label: 'Últimos 7 días' },
  { id: 'mes', label: 'Este mes' },
  { id: '30d', label: 'Últimos 30 días' },
  { id: 'todo', label: 'Todo' },
  { id: 'rango', label: 'Elegir fechas' },
];

const ESTADOS = {
  aprobado: { label: 'Aprobado', variant: 'success' },
  pendiente: { label: 'Pendiente', variant: 'warning' },
  rechazado: { label: 'Rechazado', variant: 'error' },
  cancelado: { label: 'Cancelado', variant: 'default' },
};

const iso = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const rangoDe = (periodo, rango) => {
  const hoy = new Date();
  const haceDias = (n) => {
    const d = new Date(hoy);
    d.setDate(d.getDate() - n);
    return iso(d);
  };
  switch (periodo) {
    case 'hoy': return { desde: iso(hoy), hasta: iso(hoy) };
    case '7d': return { desde: haceDias(6), hasta: iso(hoy) };
    case 'mes': return { desde: iso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), hasta: iso(hoy) };
    case '30d': return { desde: haceDias(29), hasta: iso(hoy) };
    case 'rango': return { desde: rango.desde || undefined, hasta: rango.hasta || undefined };
    default: return {};
  }
};

const formatCurrency = (value) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0, maximumFractionDigits: 2 })
    .format(Number(value) || 0);

const formatFechaHora = (valor) =>
  valor ? new Date(valor).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const Kpi = ({ icon: Icon, label, value, detalle, variant = 'default' }) => (
  <Card className={`dashboard-stat dashboard-stat--${variant}`}>
    <div className="dashboard-stat__icon" aria-hidden="true"><Icon size={24} /></div>
    <div>
      <p className="dashboard-stat__label">{label}</p>
      <p className="dashboard-stat__value">{value}</p>
      {detalle && <p className="dashboard-table__text" style={{ margin: 0 }}>{detalle}</p>}
    </div>
  </Card>
);

const PagosPanel = ({ esAdmin, empresaId = null }) => {
  const [periodo, setPeriodo] = useState('mes');
  const [rango, setRango] = useState({ desde: '', hasta: '' });
  const [estado, setEstado] = useState('');
  const [tipo, setTipo] = useState('');
  // Filtro por quién registró el cobro en mostrador: { id, nombre } o null.
  const [cobrador, setCobrador] = useState(null);
  // La página vuelve a 1 si cambia la empresa elegida en el filtro del panel.
  const [paginaEstado, setPaginaEstado] = useState({ empresaId, n: 1 });
  const pagina = paginaEstado.empresaId === empresaId ? paginaEstado.n : 1;
  const setPagina = (valor) => setPaginaEstado({ empresaId, n: typeof valor === 'function' ? valor(pagina) : valor });
  const [recarga, setRecarga] = useState(0);
  const [resultado, setResultado] = useState(null);

  const params = useMemo(() => {
    const p = { ...rangoDe(periodo, rango), page: pagina, limit: POR_PAGINA };
    if (estado) p.estado = estado;
    if (tipo) p.tipo = tipo;
    if (cobrador) p.registradoPor = cobrador.id;
    if (esAdmin && empresaId) p.empresaId = empresaId;
    return p;
  }, [periodo, rango, estado, tipo, cobrador, pagina, esAdmin, empresaId]);
  const clave = `${JSON.stringify(params)}#${recarga}`;
  const cargando = resultado?.clave !== clave;

  useEffect(() => {
    let cancelado = false;
    pagoService.listarCobros(params)
      .then((res) => { if (!cancelado) setResultado({ clave, ...res.data }); })
      .catch((err) => { if (!cancelado) setResultado({ clave, error: mensajeDeError(err, 'No se pudieron cargar los pagos') }); });
    return () => { cancelado = true; };
  }, [params, clave]);

  // Cambiar un filtro vuelve a la primera página.
  const conPagina1 = (setter) => (valor) => { setter(valor); setPagina(1); };

  const datos = resultado && !resultado.error ? resultado : null;
  const resumen = datos?.resumen;
  const filas = datos?.data || [];
  const meta = datos?.meta;
  const porDia = datos?.porDia || [];
  const porCobrador = datos?.porCobrador || [];
  const noCobrados = (resumen?.porEstado?.rechazado?.cantidad || 0) + (resumen?.porEstado?.cancelado?.cantidad || 0);

  return (
    <div className="animate-fade-in dashboard-tab">
      <div className="dashboard-chips" role="group" aria-label="Período">
        {PERIODOS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`dashboard-view-mode-tab ${periodo === p.id ? 'dashboard-view-mode-tab--active' : ''}`}
            aria-pressed={periodo === p.id}
            onClick={() => conPagina1(setPeriodo)(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="dashboard-filter-bar">
        {periodo === 'rango' && (
          <>
            <label className="dashboard-filter-bar__label" htmlFor="pagos-desde">Desde</label>
            <input id="pagos-desde" type="date" className="dashboard-filter-bar__select" style={{ minWidth: 0 }}
              value={rango.desde} max={rango.hasta || undefined}
              onChange={(e) => conPagina1(setRango)({ ...rango, desde: e.target.value })} />
            <label className="dashboard-filter-bar__label" htmlFor="pagos-hasta">Hasta</label>
            <input id="pagos-hasta" type="date" className="dashboard-filter-bar__select" style={{ minWidth: 0 }}
              value={rango.hasta} min={rango.desde || undefined}
              onChange={(e) => conPagina1(setRango)({ ...rango, hasta: e.target.value })} />
          </>
        )}
        <label className="dashboard-filter-bar__label" htmlFor="pagos-estado">Estado</label>
        <select id="pagos-estado" className="dashboard-filter-bar__select" style={{ minWidth: 160 }} value={estado} onChange={(e) => conPagina1(setEstado)(e.target.value)}>
          <option value="">Todos</option>
          <option value="aprobado">Aprobados</option>
          <option value="pendiente">Pendientes</option>
          <option value="rechazado">Rechazados</option>
          <option value="cancelado">Cancelados</option>
        </select>
        <label className="dashboard-filter-bar__label" htmlFor="pagos-tipo">Medio</label>
        <select id="pagos-tipo" className="dashboard-filter-bar__select" style={{ minWidth: 160 }} value={tipo} onChange={(e) => conPagina1(setTipo)(e.target.value)}>
          <option value="">Todos</option>
          <option value="mercadopago">Mercado Pago</option>
          <option value="mostrador">Mostrador</option>
        </select>
        <button type="button" className="dashboard-filter-bar__clear" style={{ marginLeft: 'auto' }} onClick={() => setRecarga((n) => n + 1)} disabled={cargando}>
          <RefreshCw size={14} aria-hidden="true" /> {cargando ? 'Cargando…' : 'Actualizar'}
        </button>
      </div>

      {resultado?.error && (
        <Card style={{ marginBottom: 'var(--space-5)' }}>
          <p style={{ margin: 0 }}>{resultado.error}</p>
        </Card>
      )}

      <div className="stats-grid">
        <Kpi icon={CheckCircle2} variant="success" label="Cobrado"
          value={formatCurrency(resumen?.cobrado)}
          detalle={resumen ? `${resumen.porEstado.aprobado.cantidad} pagos · MP ${formatCurrency(resumen.porTipo.mercadopago.cobrado)} · Mostrador ${formatCurrency(resumen.porTipo.mostrador.cobrado)}` : null} />
        <Kpi icon={Clock} variant="accent" label="Pendiente de pago"
          value={formatCurrency(resumen?.porEstado?.pendiente?.monto)}
          detalle={resumen ? `${resumen.porEstado.pendiente.cantidad} pagos iniciados sin completar` : null} />
        <Kpi icon={XCircle} label="Rechazados / cancelados"
          value={noCobrados}
          detalle={resumen ? formatCurrency((resumen.porEstado.rechazado?.monto || 0) + (resumen.porEstado.cancelado?.monto || 0)) : null} />
        {esAdmin ? (
          <Kpi icon={DollarSign} variant="primary" label="Tu comisión" value={formatCurrency(resumen?.comision)}
            detalle={resumen ? `Neto empresas ${formatCurrency(resumen.netoEmpresas)}` : null} />
        ) : (
          <Kpi icon={DollarSign} variant="primary" label="Neto para la empresa" value={formatCurrency(resumen?.netoEmpresas)}
            detalle={resumen ? `Comisión plataforma ${formatCurrency(resumen.comision)}` : null} />
        )}
      </div>

      {cobrador && (
        <div className="dashboard-chips" style={{ marginBottom: 'var(--space-4)' }}>
          <button type="button" className="dashboard-view-mode-tab dashboard-view-mode-tab--active" onClick={() => conPagina1(setCobrador)(null)}
            aria-label={`Quitar filtro: cobros registrados por ${cobrador.nombre}`}>
            Registrados por {cobrador.nombre} ✕
          </button>
        </div>
      )}

      {porCobrador.length > 0 && (
        <Card style={{ marginBottom: 'var(--space-5)' }}>
          <h3 className="dashboard-chart-card__title">Caja por persona</h3>
          <p className="dashboard-table__text" style={{ marginTop: 0 }}>
            Cobros en mostrador aprobados del período, según quién los registró. Tocá una persona para ver solo sus cobros.
          </p>
          <div className="table-responsive-container">
            <table className="dashboard-table">
              <caption className="sr-only">Cobros en mostrador por persona</caption>
              <thead>
                <tr>
                  <th scope="col">Registró</th>
                  <th scope="col">Cobros</th>
                  <th scope="col">Total cobrado</th>
                </tr>
              </thead>
              <tbody>
                {porCobrador.map((c) => (
                  <tr key={c.id ?? 'sin-dato'}>
                    <td>
                      {c.id ? (
                        <button type="button" className="dashboard-filter-bar__clear" style={{ padding: 0, border: 'none', background: 'none' }}
                          onClick={() => conPagina1(setCobrador)(cobrador?.id === c.id ? null : { id: c.id, nombre: c.nombre })}>
                          <span className="dashboard-table__title">{c.nombre || `Usuario #${c.id}`}</span>
                        </button>
                      ) : (
                        <span className="dashboard-table__title">Sin dato</span>
                      )}
                      <div className="dashboard-table__text">{c.id ? (c.perfil || '') : 'Cobros anteriores a este registro'}</div>
                    </td>
                    <td><div className="dashboard-table__text">{c.cantidad}</div></td>
                    <td><div className="dashboard-table__title">{formatCurrency(c.cobrado)}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {porDia.length > 0 && (
        <Card className="dashboard-chart-card" style={{ marginBottom: 'var(--space-5)' }}>
          <h3 className="dashboard-chart-card__title">Cobrado por día</h3>
          <InteractiveChart
            options={{
              chart: { id: 'cobros-por-dia', toolbar: { show: false }, fontFamily: 'Outfit, sans-serif' },
              dataLabels: { enabled: false },
              grid: { borderColor: 'var(--border-light)' },
              tooltip: { theme: 'dark', y: { formatter: (v) => formatCurrency(v) } },
              xaxis: { categories: porDia.map((d) => d.dia.split('-').reverse().slice(0, 2).join('/')), labels: { style: { colors: 'var(--text-muted)' } } },
              yaxis: { labels: { style: { colors: 'var(--text-muted)' }, formatter: (v) => formatCurrency(v) } },
              plotOptions: { bar: { borderRadius: 6 } },
              colors: ['var(--color-primary)'],
            }}
            series={[{ name: 'Cobrado', data: porDia.map((d) => d.monto) }]}
            type="bar"
            height={280}
          />
        </Card>
      )}

      <Card className="table-card" padded={false}>
        {!cargando && filas.length === 0 ? (
          <EmptyState icon={CreditCard} title="No hay pagos para mostrar" description="Probá con otro período, estado o medio de pago." />
        ) : (
          <div className="table-responsive-container">
            <table className="dashboard-table">
              <caption className="sr-only">Pagos y cobros</caption>
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Comprobante</th>
                  <th scope="col">Reserva / Viaje</th>
                  <th scope="col">Cliente</th>
                  {esAdmin && <th scope="col">Empresa</th>}
                  <th scope="col">Monto</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((p) => {
                  const est = ESTADOS[p.estado] || { label: p.estado, variant: 'default' };
                  return (
                    <tr key={`${p.tipo}-${p.id}`}>
                      <td><div className="dashboard-table__text">{formatFechaHora(p.fecha)}</div></td>
                      <td>
                        <div className="dashboard-table__title">#{p.comprobante}</div>
                        <div className="dashboard-table__text">{p.formaPago || (p.tipo === 'mostrador' ? 'Mostrador' : 'Mercado Pago')}{p.mpPaymentId ? ` · MP ${p.mpPaymentId}` : ''}</div>
                        {p.tipo === 'mostrador' && (
                          <div className="dashboard-table__text">
                            Registró: {p.registradoPor
                              ? `${[p.registradoPor.nombre, p.registradoPor.apellido].filter(Boolean).join(' ')}${p.registradoPor.perfil ? ` (${p.registradoPor.perfil})` : ''}`
                              : 'sin dato'}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="dashboard-table__title">#{p.reservaId} · {p.viaje ? `${p.viaje.origenLocalidad} → ${p.viaje.destinoLocalidad}` : 'Sin viaje'}</div>
                        <div className="dashboard-table__text">
                          {p.viaje ? `${p.viaje.fechaViaje} · ${String(p.viaje.horarioSalida || '').slice(0, 5)} hs · ` : ''}{p.pasajeros} pax
                        </div>
                      </td>
                      <td>
                        <div className="dashboard-table__title">{p.cliente ? `${p.cliente.nombre} ${p.cliente.apellido}` : 'Sin datos'}</div>
                        <div className="dashboard-table__text">{p.cliente?.email || ''}</div>
                      </td>
                      {esAdmin && <td><div className="dashboard-table__text">{p.empresa?.nombre || 'Sin empresa'}</div></td>}
                      <td>
                        <div className="dashboard-table__title">{formatCurrency(p.monto)}</div>
                        {p.tipo === 'mercadopago' && (
                          <div className="dashboard-table__text">
                            {esAdmin ? `Comisión ${formatCurrency(p.comision)}` : `Neto ${formatCurrency(p.neto)}`}
                          </div>
                        )}
                      </td>
                      <td>
                        <Badge variant={est.variant}>{est.label}</Badge>
                        {p.estado !== 'aprobado' && (
                          <div className="dashboard-table__text" style={{ marginTop: 4 }}>
                            {p.reservaPagada ? 'La reserva se pagó en otro intento' : 'Reserva sin pagar'}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {meta && meta.totalPages > 1 && (
          <div className="dashboard-card-head" style={{ borderBottom: 'none', borderTop: '1px solid var(--border)' }}>
            <span className="dashboard-table__text">Página {meta.page} de {meta.totalPages} · {meta.total} movimientos</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="dashboard-filter-bar__clear" disabled={pagina <= 1 || cargando} onClick={() => setPagina((n) => n - 1)}>
                <ChevronLeft size={14} aria-hidden="true" /> Anterior
              </button>
              <button type="button" className="dashboard-filter-bar__clear" disabled={pagina >= meta.totalPages || cargando} onClick={() => setPagina((n) => n + 1)}>
                Siguiente <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

export default PagosPanel;
