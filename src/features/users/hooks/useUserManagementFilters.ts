import { useCallback, useMemo, useState } from "react";
import type { UserRow } from "./useUserManagement";

export type UserAccountTab = "internal" | "customers";

export function useUserManagementFilters(users: UserRow[] | undefined) {
  const [search, setSearch] = useState("");
  const [filterRole, setFilterRole] = useState<string>("all");
  const [accountTab, setAccountTabState] = useState<UserAccountTab>("internal");

  const setAccountTab = useCallback((next: UserAccountTab) => {
    setAccountTabState(next);
    if (next === "customers") {
      setFilterRole("all");
    }
  }, []);

  const { internalCount, customerCount } = useMemo(() => {
    let internal = 0;
    let customers = 0;
    for (const u of users ?? []) {
      if (u.role === "customer") {
        customers += 1;
      } else {
        internal += 1;
      }
    }
    return { internalCount: internal, customerCount: customers };
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return (users ?? []).filter((u) => {
      const isCustomer = u.role === "customer";
      if (accountTab === "customers" && !isCustomer) return false;
      if (accountTab === "internal" && isCustomer) return false;
      const matchesSearch = !search ||
        (u.full_name ?? "").toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q);
      const matchesRole = accountTab === "customers" || filterRole === "all" || u.role === filterRole;
      return matchesSearch && matchesRole;
    });
  }, [users, search, filterRole, accountTab]);

  return {
    search,
    setSearch,
    filterRole,
    setFilterRole,
    accountTab,
    setAccountTab,
    internalCount,
    customerCount,
    filtered,
  };
}
