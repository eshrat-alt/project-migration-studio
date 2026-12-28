import type { QueryClient } from "@tanstack/react-query";

interface Page<T> {
  items: T[];
  count: number;
}

/**
 * Optimistically patches a single row across all cached paginated queries
 * matching `queryKeyPrefix`, returning a rollback function for failures.
 */
export async function optimisticPageUpdate<T extends { id: string }>(
  queryClient: QueryClient,
  queryKeyPrefix: readonly unknown[],
  id: string,
  patch: Partial<T>,
): Promise<() => void> {
  await queryClient.cancelQueries({ queryKey: queryKeyPrefix });
  const previous = queryClient.getQueriesData<Page<T>>({ queryKey: queryKeyPrefix });
  queryClient.setQueriesData<Page<T>>({ queryKey: queryKeyPrefix }, (old) =>
    old
      ? {
          ...old,
          items: old.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        }
      : old,
  );
  return () => {
    for (const [key, data] of previous) queryClient.setQueryData(key, data);
  };
}
