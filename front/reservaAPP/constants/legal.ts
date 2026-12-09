import { Linking } from "react-native";

/** Sitio web donde están publicadas la política de privacidad y los términos. */
export const SITIO_WEB = "https://vyv-reservas.vercel.app";

export const URL_TERMINOS = `${SITIO_WEB}/terminos`;
export const URL_PRIVACIDAD = `${SITIO_WEB}/privacidad`;
export const URL_ELIMINAR_CUENTA = `${SITIO_WEB}/eliminar-cuenta`;

export const abrirEnlace = (url: string) => {
  Linking.openURL(url).catch(() => {});
};
