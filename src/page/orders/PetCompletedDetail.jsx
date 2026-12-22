"use client";

import { useOrderReports } from "@/hooks/useOrders";
import { reportsSectionTitle, reportsToEntries } from "@/services/orders";
import { RegisterDataPrompt, useNeedsRegistration } from "@/components/RegisteredData";
import CompletedPetDetail from "@/pages/orders/CompletedPetDetail";
import CompletedRepairDetail from "@/pages/orders/CompletedRepairDetail";

export default function PetCompletedDetail({ order }) {
  const needsRegistration = useNeedsRegistration();
  const reports = useOrderReports(order?.id);
  const reportEntries = reportsToEntries(reports.list);
  const assignment = order
    ? {
        ...order,
        completedDetail: {
          reports: reportEntries,
          reportsTitle: reportsSectionTitle(order.kind, reportEntries.length),
          reportsFooter: "",
        },
      }
    : undefined;

  if (needsRegistration) {
    return (
      <div className="px-5 py-4">
        <RegisterDataPrompt afterRegistered="即可查看訂單。" />
      </div>
    );
  }

  if (!assignment || assignment.status !== "done") {
    return <p className="px-4 py-8 text-sm text-[#797979]">找不到這張已完成訂單。</p>;
  }

  if (assignment.kind === "repair") {
    return <CompletedRepairDetail assignment={assignment} />;
  }

  return <CompletedPetDetail assignment={assignment} />;
}
