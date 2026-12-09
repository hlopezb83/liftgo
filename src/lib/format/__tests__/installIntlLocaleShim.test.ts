import { afterEach, describe, expect, it } from "vitest";
import { installIntlLocaleShim } from "../installIntlLocaleShim";

const NativeLocale = Intl.Locale;

afterEach(() => {
  (Intl as { Locale: typeof Intl.Locale }).Locale = NativeLocale;
});

describe("installIntlLocaleShim", () => {
  it("cae a `en` cuando el tag no es BCP-47 válido y conserva los válidos", () => {
    installIntlLocaleShim();
    expect(new Intl.Locale("not a locale!").baseName).toBe("en");
    expect(new Intl.Locale("es-MX").baseName).toBe("es-MX");
    expect(new Intl.Locale("es-MX")).toBeInstanceOf(NativeLocale);
  });

  it("es idempotente: reinstalar no vuelve a envolver el constructor", () => {
    installIntlLocaleShim();
    const first = Intl.Locale;
    installIntlLocaleShim();
    expect(Intl.Locale).toBe(first);
    expect(Intl.Locale).not.toBe(NativeLocale);
  });
});
