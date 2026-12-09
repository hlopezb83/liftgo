import { roundMoney } from "@/lib/money";
import { defineEntityQueries } from "@/lib/query/defineEntityQueries";
import { operationSummaryKeys } from "@/lib/query/operationSummaryKeys";
import { callRpc } from "@/lib/rpc";
import type {
  DashboardStats,
  FinancialKpis,
  MrrDetail,
} from "./queryKeys";

export const mrrDetailQueries = defineEntityQueries<"dashboard-mrr-detail", MrrDetail>(
  "dashboard-mrr-detail",
  {
    list: () => async () => {
      const result = await callRpc<MrrDetail>("get_mrr_detail");
      return {
        items: result?.items ?? [],
        total_mrr: roundMoney(result?.total_mrr ?? 0),
        fx_missing_count: Number(result?.fx_missing_count ?? 0),
      };
    },
  },
);

export const financialKpisQueries = defineEntityQueries<"dashboard-financial-kpis", FinancialKpis>(
  "dashboard-financial-kpis",
  {
    list: () => () => callRpc<FinancialKpis>("get_financial_kpis"),
    staleTime: 30_000,
  },
);

export const dashboardStatsQueries = defineEntityQueries<"dashboard-stats", DashboardStats>(
  operationSummaryKeys.dashboardStats.all[0],
  {
    list: () => async () => callRpc<DashboardStats>("get_dashboard_stats"),
    staleTime: 30_000,
  },
);
