import { useQuery } from "@tanstack/react-query";
import { meQuery } from "@/lib/queries";

export function useCurrentUser() {
  const { data } = useQuery(meQuery);
  const roles = data?.roles ?? [];
  const isAdmin = roles.includes("admin");
  return {
    user: data?.user ?? null,
    profile: data?.profile ?? null,
    roles,
    isAdmin,
    canManageStock: isAdmin || roles.includes("storekeeper"),
  };
}
