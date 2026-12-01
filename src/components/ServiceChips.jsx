"use client";

import { useMemo } from "react";
import { FreeMode, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import { useThirdPartyGlobal } from "@/context/ThirdPartyGlobalContext";

import "swiper/css";

const ALL_CHIP = { id: "all", label: "全部服務" };

const FALLBACK_ITEMS = [
  ALL_CHIP,
  { id: "repair", label: "維修安裝服務" },
  { id: "pet", label: "寵物服務" },
];

function skillTabId(skillId) {
  const n = Number(skillId);
  if (n === 1) return "repair";
  if (n === 2) return "pet";
  return String(skillId);
}

function chipsFromGlobal(global) {
  const skills = Array.isArray(global?.skills) ? global.skills : [];
  if (!skills.length) return FALLBACK_ITEMS;
  return [
    ALL_CHIP,
    ...skills.map((skill) => ({
      id: skillTabId(skill.id),
      label: String(skill.name ?? "").trim() || `服務 ${skill.id}`,
    })),
  ];
}

export function ServiceChips({ current, onSelect }) {
  const { global, ready } = useThirdPartyGlobal();
  const items = useMemo(
    () => (ready && global ? chipsFromGlobal(global) : FALLBACK_ITEMS),
    [global, ready],
  );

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