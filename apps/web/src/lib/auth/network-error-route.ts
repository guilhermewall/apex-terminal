// Edge-safe: usado pelo middleware e pela página /network-error.

/** Página mostrada quando a API não responde e não há access token para seguir. */
export const NETWORK_ERROR_PATH = '/network-error';

/**
 * Header da requisição repassada (rewrite) com o que foi pedido, "GET /reservations", para o
 * canhoto da tela de erro de rede. Sem a query: ela pode trazer dados da busca.
 */
export const REQUESTED_HEADER = 'x-apex-requested';
