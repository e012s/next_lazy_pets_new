import { ServiceIcon } from "@/components/orders/ServiceIcon";
import { iconSrc } from "@/icons/sources";

/** @param {{ kind: "repair" | "boarding" | "walk" | "groom" | "pet"; serviceIcon?: string | null }} props */
export function OrderDetailHeaderIcon({ kind, serviceIcon }) {
  if (kind === "repair") {
    return (
      <ServiceIcon
        src={serviceIcon}
        fallback={iconSrc["repair-ac"]}
        alt=""
        aria-hidden
        className="inline-block size-12 shrink-0 object-contain"
      />
    );
  }
  if (kind === "boarding") {
    return (
      <ServiceIcon
        src={serviceIcon}
        fallback={iconSrc["pet-boarding"]}
        alt=""
        aria-hidden
        className="inline-block size-[50px] shrink-0 object-contain"
      />
    );
  }
  if (kind === "groom") {
    return (
      <ServiceIcon
        src={serviceIcon}
        fallback={iconSrc["pet-groom"]}
        alt=""
        aria-hidden
        className="inline-block size-[50px] shrink-0 object-contain"
      />
    );
  }
  return (
    <ServiceIcon
      src={serviceIcon}
      fallback={iconSrc["pet-walk"]}
      alt=""
      aria-hidden
      className="inline-block size-[50px] shrink-0 object-contain"
    />
  );
}