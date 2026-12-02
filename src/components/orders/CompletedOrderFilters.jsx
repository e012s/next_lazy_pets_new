"use client";

import { useEffect, useMemo, useState } from "react";
import { FilterDropdown } from "@/components/orders/FilterDropdown";
import { useThirdPartyGlobal } from "@/context/ThirdPartyGlobalContext";
import {
  SERVICE_CATALOG_ALL_ONLY,
  serviceCatalogFromGlobal,
} from "@/library/serviceSkills";
import { formatDoneMonthLabel } from "@/services/orders";

export function CompletedOrderFilters({ month, monthOptions, serviceId, onMonthChange, onServiceChange }) {
  const [openFilter, setOpenFilter] = useState(null);
  const { global, ready } = useThirdPartyGlobal();

  const monthSelectOptions = useMemo(
    () => monthOptions.map((m) => ({ id: m, label: formatDoneMonthLabel(m) })),
    [monthOptions],
  );

  const serviceSelectOptions = useMemo(
    () => (ready && global ? serviceCatalogFromGlobal(global) : SERVICE_CATALOG_ALL_ONLY),
    [global, ready],
  );

  useEffect(() => {
    if (serviceSelectOptions.some((item) => item.id === serviceId)) return;
    onServiceChange("all");
  }, [serviceId, serviceSelectOptions, onServiceChange]);

  return (
    <div className="grid grid-cols-2 gap-3">
      <FilterDropdown
        ariaLabel="篩選月份"
        value={month ?? monthOptions[0]}
        options={monthSelectOptions}
        open={openFilter === "month"}
        onOpenChange={(open) => setOpenFilter(open ? "month" : null)}
        onChange={(id) => onMonthChange(Number(id))}
      />
      <FilterDropdown
        ariaLabel="篩選服務類型"
        value={serviceId}
        options={serviceSelectOptions}
        open={openFilter === "service"}
        onOpenChange={(open) => setOpenFilter(open ? "service" : null)}
        onChange={(id) => onServiceChange(String(id))}
      />
    </div>
  );
}
