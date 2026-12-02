export function FindTaskCardRow({ iconSrc: src, label, children, valueClassName }) {
  return (
    <li className="flex gap-3 py-3 first:pt-3 last:pb-0">
      <img src={src} alt="" aria-hidden className="mt-0.5 size-5 shrink-0 object-contain" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-caption font-bold text-foreground">{label}</p>
        <div className={valueClassName ?? "text-[14px] font-normal leading-5 text-muted"}>
          {children}
        </div>
      </div>
    </li>
  );
}