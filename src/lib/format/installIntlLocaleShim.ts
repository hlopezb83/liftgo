/**
 * Shim de `Intl.Locale` (portado de main.tsx): react-day-picker v10 llama
 * `new Intl.Locale(defaultLocale.code)` al cargar su chunk. El `code` bundleado
 * no es BCP-47 válido en Chromium estricto y lanza RangeError, así que el
 * constructor envuelto cae en silencio a `en`.
 *
 * Idempotente: reinstalar (HMR, tests) no vuelve a envolver el shim.
 */
const SHIM_MARKER = Symbol.for("liftgo.intlLocaleShim");

type ShimmedLocale = typeof Intl.Locale & { [SHIM_MARKER]?: true };

export function installIntlLocaleShim(): void {
  const current = Intl.Locale as ShimmedLocale;
  if (current[SHIM_MARKER]) return;
  const shim = new Proxy(current, {
    construct(target, args: ConstructorParameters<typeof Intl.Locale>) {
      try {
        return new target(...args);
      } catch {
        return new target("en");
      }
    },
    get(target, property, receiver) {
      if (property === SHIM_MARKER) return true;
      return Reflect.get(target, property, receiver) as unknown;
    },
  });
  (Intl as { Locale: typeof Intl.Locale }).Locale = shim;
}
