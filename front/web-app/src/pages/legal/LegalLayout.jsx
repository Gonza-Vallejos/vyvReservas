import { useEffect } from 'react';
import { LEGAL } from '../../constants/legal';
import './legal.css';

/** Estructura común de las páginas legales. */
const LegalLayout = ({ titulo, children }) => {
  useEffect(() => {
    document.title = `${titulo} · ${LEGAL.marca}`;
    window.scrollTo(0, 0);
  }, [titulo]);

  return (
    <article className="legal-page">
      <h1>{titulo}</h1>
      <p className="legal-page__meta">Versión {LEGAL.version} · Vigente desde el {LEGAL.vigenteDesde}</p>
      {children}
    </article>
  );
};

export default LegalLayout;
