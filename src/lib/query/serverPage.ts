function lastPageIndex(totalCount: number, pageSize: number): number {
  return Math.max(0, Math.ceil(totalCount / pageSize) - 1);
}

function clampPageIndex(
  requestedPage: number,
  totalCount: number,
  pageSize: number,
): number {
  return Math.min(Math.max(0, requestedPage), lastPageIndex(totalCount, pageSize));
}

type PageQueryResponse<T> = {
  data: T[] | null;
  count: number | null;
  error: { code?: string; message?: string } | null;
};

type CountQueryResponse = {
  count: number | null;
  error: { code?: string; message?: string } | null;
};

export async function fetchSupabaseServerPage<T>({
  page,
  pageSize,
  fetchPage,
  fetchCount,
  countErrorMessage,
}: {
  page: number;
  pageSize: number;
  fetchPage: (pageIndex: number) => PromiseLike<PageQueryResponse<T>>;
  fetchCount: () => PromiseLike<CountQueryResponse>;
  countErrorMessage: string;
}): Promise<{ items: T[]; totalCount: number; pageIndex: number }> {
  let pageIndex = page;
  let response = await fetchPage(pageIndex);

  if (response.error?.code === "PGRST103") {
    const countResponse = await fetchCount();
    if (countResponse.error) throw countResponse.error;
    if (countResponse.count === null) throw new Error(countErrorMessage);
    const clamped = clampPageIndex(pageIndex, countResponse.count, pageSize);
    if (clamped >= pageIndex) throw response.error;
    pageIndex = clamped;
    response = await fetchPage(pageIndex);
  }

  if (response.error) throw response.error;
  if (response.count === null) throw new Error(countErrorMessage);

  const clamped = clampPageIndex(pageIndex, response.count, pageSize);
  if (clamped !== pageIndex) {
    pageIndex = clamped;
    response = await fetchPage(pageIndex);
    if (response.error) throw response.error;
    if (response.count === null) throw new Error(countErrorMessage);
  }

  return { items: response.data ?? [], totalCount: response.count, pageIndex };
}
