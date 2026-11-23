import { iconSrc } from "@/icons/sources";

/** @param {{ kind: "repair" | "boarding" | "walk" | "groom" | "pet" }} props */
export function OrderDetailHeaderIcon({ kind }) {
  if (kind === "repair") {
    return (
      <img
        src={iconSrc["repair-ac"]}
        alt=""
        aria-hidden
        className="inline-block size-12 shrink-0 object-contain"
      />
    );
  }
  if (kind === "boarding") {
    return (
      <img
        src={iconSrc["pet-boarding"]}
        alt=""
        aria-hidden
        className="inline-block size-[50px] shrink-0 object-contain"
      />
    );
  }
  if (kind === "groom") {
    return (
      <img
        src={iconSrc["pet-groom"]}
        alt=""
        aria-hidden
        className="inline-block size-[50px] shrink-0 object-contain"
      />
    );
  }
  return (
    <img
      src={iconSrc["pet-walk"]}
      alt=""
      aria-hidden
      className="inline-block size-[50px] shrink-0 object-contain"
    />
  );
}