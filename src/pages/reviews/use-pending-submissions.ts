import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Review } from "./review-presentation";

import { fetchGet } from "@/helper/fetchHelper";

type PendingScope = { organization: string; enabled: boolean } & (
  | { module: "pool-change" | "asset-pool-record"; poolId: string }
  | { module: "mining-account"; poolId?: never }
);

export function usePendingSubmissions({ module, organization, poolId, enabled }: PendingScope) {
  const client = useQueryClient();
  const actor = localStorage.getItem("user_id");
  const queryKey = ["reviews", actor, organization, "mine", module, poolId, "pending"];
  return useQuery<Review[]>({
    queryKey,
    enabled: enabled && !!actor && !!organization && (module === "mining-account" || Number(poolId) > 0),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: (query) => (query.state.data?.length ? 15_000 : false),
    queryFn: async ({ signal }): Promise<Review[]> => {
      const items = new Map<number, Review>();
      // 申请单独分页；正式记录即使不在表格第一页，也能关联到它自己的申请。
      let received = 0;
      for (let page = 1; ; page++) {
        const result = await fetchGet(
          "/reviews",
          { organization, view: "mine", module, ...(poolId && { poolId }), status: "pending", page },
          { signal },
        );
        const { items: rows, total }: { items: Review[]; total: number } = result.data;
        for (const row of rows) {
          if (row.status === "pending") items.set(row.id, row);
        }
        received += rows.length;
        if (!rows.length || received >= total) break;
      }
      const previous = client.getQueryData<Review[]>(queryKey);
      if (previous?.some((row) => !items.has(row.id))) {
        // 办结后刷新对应的正式列表。矿池账户可能联动主备两条记录。
        const listKey =
          module === "mining-account"
            ? ["mining-pool-list", organization]
            : [module === "pool-change" ? "pool-list" : "asset-pool-record-list", poolId];
        await client.invalidateQueries({ queryKey: listKey });
        if (module === "mining-account") {
          await client.invalidateQueries({ queryKey: ["mining-hash-list", organization] });
        }
        if (
          module === "pool-change" &&
          previous.some((r) => r.operation.includes(".transfer-") && !items.has(r.id))
        ) {
          await Promise.all([
            client.invalidateQueries({ queryKey: ["transfer-records", organization] }),
            client.invalidateQueries({ queryKey: ["mining-hash-list", organization] }),
            client.invalidateQueries({ queryKey: ["mining-pool-list", organization] }),
          ]);
        }
      }
      return [...items.values()];
    },
  });
}
