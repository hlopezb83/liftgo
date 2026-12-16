import "@/lib/forms/zodConfig";
import { zodResolver as hookformZodResolver } from "@hookform/resolvers/zod";
import type { FieldValues, Resolver } from "react-hook-form";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function zodResolver<Values extends FieldValues>(schema: any): Resolver<Values> {
  return hookformZodResolver(schema) as unknown as Resolver<Values>;
}

export { zodResolver as typedZodResolver } from "@hookform/resolvers/zod";
