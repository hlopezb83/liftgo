// Patrón puro de RFC sin dependencias para módulos de observabilidad y arranque
// que no deben arrastrar Zod ni los catálogos fiscales del SAT al bundle inicial.
export const RFC_REGEX = /^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$/;
