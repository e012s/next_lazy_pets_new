"use client";

import "./NewWelcome.css";
import { useCallback, useEffect, useRef, useState } from "react";

const IMG = "/images/newlogin";

const PAGES = [
  {
    id: "WE01",
    headline: ["想自由接單？", "揾 Lazy 開工！"],
    sub: "寵物照顧・維修安裝，一個 App 接單",
    header: 440,
  },
  {
    id: "WE02",
    headline: ["附近有單？", "報價接單就得！"],
    sub: "維修任務睇預算，合適就報價",
    header: 300,
  },
  {
    id: "WE03",
    headline: ["準時收錢", "自動過數"],
    sub: "完成任務後，經 FPS 自動過數",
    header: 300,
  },
];

const THRESHOLD = 50;
function useFit(designH) {
  const ref = useRef(null);
  const [fit, setFit] = useState(1);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const h = el.getBoundingClientRect().height;
      // Snap to 1 near the 812 layout so that frame stays pixel-identical.
      const next = h >= 580 ? 1 : Math.min(1, h / designH);
      setFit(Number.isFinite(next) && next > 0 ? next : 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [designH]);

  return [ref, fit];
}

function ExpertPill() {
  return (
    <span className="rounded-[10px] bg-white px-2 py-[2px] text-[12px] leading-[17px] text-[#0091b2]">
      專家版
    </span>
  );
}

function PartnerMark() {
  return (
    <div className="flex items-center gap-2">
      <img src={`${IMG}/partner-logo.png`} alt="Lazy" className="h-[40px] w-[40px] object-contain" />
      <ExpertPill />
    </div>
  );
}

function Hero({ id, height }) {
  const src = id === "WE01" ? `${IMG}/we01-header.png` : `${IMG}/we02-header.png`;
  return (
    <div className="nw-hero" style={{ height: `calc(${height}px + env(safe-area-inset-top, 0px))` }}>
      <img src={src} alt="" />
    </div>
  );
}

function ScaledStage({ fit, children }) {
  return (
    <div className="nw-art-fit">
      <div
        className="nw-art-stage"
        style={{
          width: 375, 
          height: "100%",
          top: "env(safe-area-inset-top, 0px)",
          transform: `translateX(-50%) scale(${fit})`,
          transformOrigin: "top center",
        }}
      >
        {children}
      </div>
    </div>
  );
}

function We01Art() {
  return (
    <>
      <img src={`${IMG}/we01-front.png`} alt="" className="absolute left-[36px] top-[92px] h-[225.12px] w-[107.52px] object-contain" draggable={false}/>
      <img src={`${IMG}/we01-characters.png`} alt="" className="absolute left-[100px] top-[208px] h-[328.9px] w-[230px] object-contain" draggable={false}/>
    </>
  );
}

function Tag({ children, tone = "blue" }) {
  const tones = {
    blue: "bg-[#e8f6fa] text-[#0091b2]",
    done: "bg-[#e8f6ee] text-[#3d9a64]",
    wait: "bg-[#fff4e5] text-[#c47c12]",
  };
  return <span className={`rounded px-2 py-0.5 text-[11px] leading-4 ${tones[tone]}`}>{children}</span>;
}

function F7({ name, size = 22, className = "" }) {
  return <i className={`f7-icons ${className}`} style={{ fontSize: size }}>{name}</i>;
}

function We02Card() {
  return (
    <div className="nw-card absolute left-[30px] top-[190px] h-[367px] w-[315px] px-[18px] pt-[18px]">
      <div className="flex h-11 items-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-[#e8f6fa] text-[#0091b2]">
          <F7 name="snowflake" />
        </span>
        <div className="ml-3 min-w-0 flex-1">
          <p className="text-[15px] font-bold leading-[22px] text-[#4d5257]">冷氣更換 · #CL52345</p>
          <p className="text-[12px] leading-[17px] text-[#797979]">沙田 · 09/12 14:00–16:00</p>
        </div>
        <Tag>新任務</Tag>
      </div>
      <div className="mt-[12px] flex h-[39px] items-center rounded-lg bg-[#f4f6f8] px-3">
        <span className="text-[12px] leading-[17px] text-[#797979]">客人預算</span>
        <span className="ml-2 text-[16px] font-bold leading-[23px] text-[#4d5257]">$800 – 1,200</span>
      </div>
      <div className="mt-3 h-px bg-[#e6eaee]" />
      <p className="mt-3 text-[13px] font-bold leading-[19px] text-[#4d5257]">報價方式</p>
      <div className="mt-3 flex gap-2">
        <span className="flex h-[31px] items-center rounded-full bg-[#0091b2] px-4 text-[13px] font-bold leading-[19px] text-white">固定價</span>
        <span className="flex h-[33px] items-center rounded-full border border-[#c6ccd2] px-4 text-[13px] leading-[19px] text-[#797979]">價錢範圍</span>
      </div>
      <p className="mt-4 text-[13px] font-bold leading-[19px] text-[#4d5257]">你的報價</p>
      <div className="mt-3 flex h-12 items-center rounded-lg border border-[#c6ccd2] px-4 text-[20px] font-bold text-[#4d5257]">$ 1,100</div>
      <button type="button" tabIndex={-1} className="mt-3 flex h-11 w-full items-center justify-center rounded-lg bg-[#0091b2] text-[15px] font-bold text-white">
        提交報價
      </button>
    </div>
  );
}

function Row({ icon, title, meta, amount, tag, wait }) {
  return (
    <div className="flex h-[68px] items-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-[#e8f6fa] text-[#0091b2]">
        <F7 name={icon} size={20} />
      </span>
      <div className="ml-3 min-w-0 flex-1">
        <p className="text-[14px] font-bold leading-5 text-[#4d5257]">{title}</p>
        <p className="text-[11px] leading-4 text-[#797979]">{meta}</p>
      </div>
      <div className="flex w-[51px] flex-col items-end">
        <span className={`text-[15px] font-bold leading-[22px] ${wait ? "text-[#4d5257]" : "text-[#3d9a64]"}`}>{amount}</span>
        <Tag tone={wait ? "wait" : "done"}>{tag}</Tag>
      </div>
    </div>
  );
}

function We03Card() {
  return (
    <div className="nw-card absolute left-[30px] top-[168px] flex h-[389px] w-[315px] flex-col px-[18px] pt-[18px]">
      <div className="h-12">
        <p className="text-[16px] font-bold leading-[23px] text-[#4d5257]">10月明細</p>
        <p className="text-[12px] leading-[17px] text-[#797979]">11月7日 FPS 自動過數</p>
      </div>
      <Row icon="paw" title="散步 60分 · 多多" meta="10月26日 · 訂單 $200" amount="+$160" tag="已完成" />
      <div className="h-px bg-[#e6eaee]" />
      <Row icon="scissors" title="美容 全套 · 中型犬" meta="10月20日 · 訂單 $1,050" amount="+$840" tag="已完成" />
      <div className="h-px bg-[#e6eaee]" />
      <Row icon="house" title="寄宿 4晚 · 多多" meta="10月1–5日 · 訂單 $2,420" amount="$1,936" tag="待完成" wait />
      <div className="h-px bg-[#e6eaee]" />
      <Row icon="heart_circle" title="上門照顧 · 波波" meta="10月12日 · 訂單 $480" amount="+$480" tag="已完成" />
      <div className="h-px bg-[#e6eaee]" />
      <p className="flex h-[31px] items-end justify-center pb-0.5 text-[13px] leading-[19px] text-[#797979]">查看過去紀錄 ›</p>
    </div>
  );
}

const START_BTN = "nw-start flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0091b2] text-[16px] font-bold text-white";

function WelcomeSlide({ item, onStart }) {
  const [artRef, fit] = useFit(100);
  return (
    <section className="nw-page">
      <Hero id={item.id} height={item.header * fit} />
      <div ref={artRef} className="nw-art">
        <ScaledStage fit={fit}>
          {item.id === "WE01" ? <We01Art /> : null}
          {item.id === "WE02" ? <We02Card /> : null}
          {item.id === "WE03" ? <We03Card /> : null}
        </ScaledStage>
      </div>
      <div className="nw-copy">
        <h1>
          {item.headline[0]}
          <br />
          <span className="nw-hl">{item.headline[1]}</span>
        </h1>
        <p>{item.sub}</p>
        {item.id === "WE03" ? (
          <button
            type="button"
            className={START_BTN}
            data-nw-start="true"
            onClick={onStart}
            onPointerDown={(event) => event.stopPropagation()}
          >
            開始
          </button>
        ) : null}
      </div>
    </section>
  );
}

export default function NewWelcome({ onDone }) {
  const [page, setPage] = useState(0);
  const [drag, setDrag] = useState(0);
  const [dragging, setDragging] = useState(false);
  const session = useRef(null);
  const pageRef = useRef(0);
  const rootRef = useRef(null);
  const last = PAGES.length - 1;

  const finish = useCallback(() => {
    onDone?.();
  }, [onDone]);

  function go(next) {
    if (next > last) finish();
    else if (next >= 0) {
      pageRef.current = next;
      setPage(next);
    }
  }

  function onPointerDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target.closest?.("[data-nw-start], .nw-skip")) return;
    session.current = { x: event.clientX };
    setDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event) {
    if (!session.current) return;
    setDrag(event.clientX - session.current.x);
  }

  function onPointerUp(event) {
    const s = session.current;
    session.current = null;
    if (!s) return;
    const dx = event.clientX - s.x;
    setDragging(false);
    setDrag(0);
    const current = pageRef.current;
    if (dx <= -THRESHOLD) go(current + 1);
    else if (dx >= THRESHOLD) go(current - 1);
  }

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const prevent = (e) => {
      if (session.current) e.preventDefault();
    };
    el.addEventListener("touchmove", prevent, { passive: false });
    return () => el.removeEventListener("touchmove", prevent);
  }, []);

  const shift = -page * 100;

  return (
    <div ref={rootRef} className="nw-root absolute inset-0 z-[900] flex flex-col overflow-hidden">
      <div
        className={`nw-track ${dragging ? "is-dragging" : ""}`}
        style={{ transform: `translateX(calc(${shift}% + ${drag}px))` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {PAGES.map((item) => (
          <WelcomeSlide key={item.id} item={item} onStart={finish} />
        ))}
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-5"
        style={{ paddingTop: "calc(24px + env(safe-area-inset-top, 0px))" }}
      >
        <PartnerMark />
        {page !== last ? (
          <button
            type="button"
            className="nw-skip pointer-events-auto px-1 py-[5px]"
            onClick={finish}
            onPointerDown={(event) => event.stopPropagation()}
          >
            略過
          </button>
        ) : (
          <span />
        )}
      </div>

      <div className="nw-dots" aria-hidden="true">
        {PAGES.map((item, i) => (
          <span key={item.id} className={`nw-dot ${i === page ? "is-on" : ""}` } />
        ))}
      </div>
    </div>
  );
}
