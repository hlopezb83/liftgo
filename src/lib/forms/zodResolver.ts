/**
 * Wrapper único de `typedZodResolver` para react-hook-form + Zod 4.
 *
 * Toda la app importa desde `@/lib/forms/zodResolver` para garantizar que
 * `zodConfig` (mensajes de error en español) esté cargado antes de validar.
 */
import "@/lib/forms/zodConfig";

export { zodResolver as typedZodResolver } from "@hookform/resolvers/zod";
