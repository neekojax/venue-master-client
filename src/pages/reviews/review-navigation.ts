import { useNavigate } from "react-router-dom";
import { ROUTE_PATHS } from "@/constants/common";

export function reviewPath(id: number | string, organization: string) {
  return ROUTE_PATHS.reviews + "/" + id + "?" + new URLSearchParams({ organization });
}

// 新旧通知、审核列表和本人历史都指向同一地址，返回时恢复原页面。
export function useOpenReview() {
  const navigate = useNavigate();
  return (id: number, org: string, from: "queue" | "notice" | "history") =>
    navigate(reviewPath(id, org), { state: { reviewFrom: from } });
}
