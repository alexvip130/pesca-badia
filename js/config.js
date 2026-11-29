// Configuración pública de la app (aquí no va nada secreto).
// Dirección del servidor de identificación (Cloudflare Worker). Vacía = identificación automática desactivada.
export const IA_URL = 'https://pesca-badia-ia.alexvip130.workers.dev/';
// Copia de seguridad de los datos públicos del servidor (rama "datos" del repositorio, en GitHub).
// Se usa cuando Cloudflare no responde: en España lo bloquean algunas operadoras durante los partidos de LaLiga.
export const ESPEJO_URL = 'https://raw.githubusercontent.com/alexvip130/pesca-badia/datos/';
export const MENSAJE_BLOQUEO = 'No se puede conectar con el servidor. Si hay fútbol, puede ser el bloqueo de LaLiga a Cloudflare en algunas operadoras: prueba más tarde o con otra conexión.';
