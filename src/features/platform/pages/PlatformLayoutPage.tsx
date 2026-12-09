/**
 * Entrada code-split del shell de Plataforma: la ruta `/platform` la carga con
 * `lazy()` para que el layout (navegación, sheet móvil, iconos) no viaje en el
 * chunk principal de la app de organización.
 */
export { PlatformLayout as default } from "../components/PlatformLayout";
