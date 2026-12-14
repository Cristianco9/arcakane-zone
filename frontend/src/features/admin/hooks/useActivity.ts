import { getActivity, type ActivityFilters } from "../api/activity";
import { useAdminQuery } from "./useAdminQuery";

export function useActivity(filters: ActivityFilters) {
  return useAdminQuery("activity", ["events", filters], request => getActivity(request, filters));
}
