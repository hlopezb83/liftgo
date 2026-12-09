// Tipos compartidos para handlers de Edge Functions (Supabase client mínimo).
// Antes vivían en stamp-cfdi/handler.ts y los importaban supabaseClientMock.ts
// y stamp-credit-note/handler.ts — un cambio en stamp-cfdi rompía toda la
// suite en cascada. Centralizar aquí desacopla los mocks de cualquier handler.

export interface QueryBuilderLike {
  select(
    cols?: string,
    opts?: { count?: "exact" | "planned" | "estimated"; head?: boolean },
  ): QueryBuilderLike;
  insert(
    rows: Record<string, unknown> | Record<string, unknown>[],
  ): QueryBuilderLike;
  update(patch: Record<string, unknown>): QueryBuilderLike;
  eq(col: string, val: unknown): QueryBuilderLike;
  in(col: string, vals: readonly unknown[]): QueryBuilderLike;
  is(col: string, val: unknown): QueryBuilderLike;
  neq(col: string, val: unknown): QueryBuilderLike;
  not(col: string, op: string, val: unknown): QueryBuilderLike;
  order(col: string, opts?: Record<string, unknown>): QueryBuilderLike;
  limit(n: number): QueryBuilderLike;
  gt?(column: string, value: unknown): QueryBuilderLike;
  range?(from: number, to: number): QueryBuilderLike;

  single(): PromiseLike<{ data: unknown; error: unknown }>;
  maybeSingle(): PromiseLike<{ data: unknown; error: unknown }>;
  then<T = { data: unknown; error: unknown; count?: number | null }>(
    onfulfilled: (
      v: { data: unknown; error: unknown; count?: number | null },
    ) => T,
  ): PromiseLike<T>;
}

export interface SupabaseLike {
  auth: {
    getClaims(
      token?: string,
    ): PromiseLike<
      {
        data: { claims?: Record<string, unknown> | null } | null;
        error: unknown;
      }
    >;
  };
  from(table: string): QueryBuilderLike;
  rpc?(
    fn: string,
    args?: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: unknown }>;
  storage: {
    from(bucket: string): {
      upload(
        path: string,
        body: Blob | Uint8Array,
        opts?: {
          contentType?: string;
          upsert?: boolean;
          cacheControl?: string;
        },
      ): PromiseLike<{ error: unknown }>;
    };
  };
}
