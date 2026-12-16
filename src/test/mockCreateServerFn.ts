export function mockCreateServerFn() {
  let validatorFn: ((data: unknown) => unknown) | undefined;
  const builder = {
    middleware: () => builder,
    validator: (fn: (data: unknown) => unknown) => {
      validatorFn = fn;
      return builder;
    },
    inputValidator: (fn: (data: unknown) => unknown) => {
      validatorFn = fn;
      return builder;
    },
    handler: (fn: (ctx: { data: unknown; context: unknown }) => unknown) => {
      const validate = validatorFn;
      return async (input: { data: unknown; context: unknown }) => {
        const validated = validate ? validate(input?.data) : input?.data;
        return fn({ ...input, data: validated });
      };
    },
  };
  return builder;
}
