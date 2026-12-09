import { parseSearch } from "./searchSerialization";

/**
 * Opciones de navegación TanStack derivadas de un href interno ya armado
 * (`/invoices?status=overdue#top`). TanStack no interpreta `?`/`#` dentro de
 * `to`, así que los hrefs dinámicos (props `href: string`, destinos de
 * retorno guardados en `location.state`) se separan aquí antes de pasarlos a
 * `<Link>` o a `navigate()`.
 */
export interface HrefTarget {
  to: string;
  search?: Record<string, string>;
  hash?: string;
}

/**
 * Separa un href interno en `{ to, search, hash }` con el mismo contrato de
 * query string que el router (`parseSearch`). Un href sólo-query (`?a=1`) o
 * sólo-hash (`#x`) conserva la ruta actual (`to: "."`).
 */
export function hrefTarget(href: string): HrefTarget {
  const hashAt = href.indexOf("#");
  const beforeHash = hashAt === -1 ? href : href.slice(0, hashAt);
  const hash = hashAt === -1 ? "" : href.slice(hashAt + 1);
  const queryAt = beforeHash.indexOf("?");
  const pathname = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt);
  const searchStr = queryAt === -1 ? "" : beforeHash.slice(queryAt + 1);
  return {
    to: pathname || ".",
    search: searchStr ? parseSearch(searchStr) : undefined,
    hash: hash || undefined,
  };
}
