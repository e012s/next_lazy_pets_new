"use client";

import { useEffect, useMemo } from "react";
import { FreeMode } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import { useThirdPartyGlobal } from "@/context/ThirdPartyGlobalContext";
import {
  SERVICE_CATALOG_ALL_ONLY,
  serviceCatalogFromGlobal,
} from "@/library/serviceSkills";

import "swiper/css";

export function ServiceChips({ current, onSelect }) {
  const { global, ready } = useThirdPartyGlobal();
  const items = useMemo(
    () => (ready && global ? serviceCatalogFromGlobal(global) : SERVICE_CATALOG_ALL_ONLY),
    [global, ready],
  );

  useEffect(() => {
    if (items.some((item) => item.id === current)) return;
    onSelect("all");
  }, [current, items, onSelect]);

  return (
    <div className="mt-4" role="tablist" aria-label="服務類型">
      <Swiper
        modules={[FreeMode]}
        spaceBetween={8}
        slidesPerView="auto"
        freeMode={{ enabled: true, momentumRatio: 0.35 }}
      >
        {items.map((item) => {
          const active = current === item.id;
          return (
            <SwiperSlide key={item.id} className="!w-auto">
              <button
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelect(item.id)}
                className={`inline-flex h-9 items-center rounded-full px-4 text-chip font-bold${active
                    ? " bg-brand text-white"
                    : " border border-[#b8c4ca] bg-white text-foreground"}`}
              >
                {item.label}
              </button>
            </SwiperSlide>
          );
        })}
      </Swiper>
    </div>
  );
}