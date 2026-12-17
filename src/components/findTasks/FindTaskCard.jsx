"use client";

import { iconSrc } from "@/icons/sources";
import { ServiceIcon } from "@/components/orders/ServiceIcon";
import { money } from "@/services/functionService";
import { repairJob } from "@/services/mock/repair";
import { RepairActions } from "@/components/findTasks/RepairActions";
import { PetActions } from "@/components/findTasks/PetActions";

function FindTaskCardRow({ iconSrc: src, label, children, valueClassName }) {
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

function PetKindIcon({ kind, serviceIcon }) {
  const key = kind === "boarding" ? "pet-boarding" : "pet-walk";
  return (
    <ServiceIcon src={serviceIcon} fallback={iconSrc[key]} alt="" aria-hidden className="size-12 shrink-0 object-contain" />
  );
}

function RepairCardBody({ job }) {
  return (
    <>
      <div className="flex gap-3">
        <ServiceIcon
          src={job.serviceIcon}
          fallback={iconSrc["repair-ac"]}
          alt=""
          aria-hidden
          className="inline-block size-12 shrink-0 object-contain"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-title font-bold text-foreground">
              {job.title} • #{job.id}
            </h2>
            <span className="shrink-0 rounded-full bg-[#e5f6fb] px-2.5 py-1 text-caption font-medium text-brand">
              {job.badge}
            </span>
          </div>
          <p className="mt-1 text-body font-normal text-muted">
            {job.published}
            {job.expires ? ` • ${job.expires}` : ""}
          </p>
        </div>
      </div>
      <ul className="mt-3 divide-y divide-[#eef0f3] border-t border-[#eef0f3]">
        <FindTaskCardRow iconSrc={iconSrc["budget"]} label="客人預算">
          <div className="text-[13px] font-normal text-muted">
            <span className="text-display font-bold leading-none text-brand">{job.budgetLabel}</span>
            <span>
              {" • 報價費 "}
              {money(job.quoteFee)}
              <span>（客人檢閱報價後才會扣除）</span>
            </span>
          </div>
        </FindTaskCardRow>
        <FindTaskCardRow iconSrc={iconSrc["order-clock"]} label="指定服務日期">
          {job.schedule}
        </FindTaskCardRow>
        <FindTaskCardRow iconSrc={iconSrc["order-location"]} label="地區">
          {job.area}
        </FindTaskCardRow>
        <FindTaskCardRow
          iconSrc={iconSrc["order-add-ons"]}
          label="維修詳情"
          valueClassName="text-[14px] font-normal leading-5 text-muted"
        >
          {job.listDetail}
        </FindTaskCardRow>
      </ul>
      <RepairActions job={job} />
    </>
  );
}

function PetCardBody({ task, onAccepted }) {
  return (
    <>
      <div className="flex gap-3">
        <PetKindIcon kind={task.kind} serviceIcon={task.serviceIcon} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-title font-bold text-foreground">
              {task.title} • #{task.id}
            </h2>
            <span className="shrink-0 rounded-full bg-[#e5f6fb] px-2.5 py-1 text-caption font-medium text-brand">
              待接單
            </span>
          </div>
          <p className="mt-1 text-body font-normal text-muted">
            {task.subtitle.replaceAll(" · ", " • ")} • {task.publishedAt}
          </p>
        </div>
      </div>
      <ul className="mt-3 divide-y divide-[#eef0f3] border-t border-[#eef0f3]">
        <FindTaskCardRow iconSrc={iconSrc["budget"]} label="服務酬勞">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-display font-bold text-brand">{task.payMain}</span>
            <span className="text-body font-normal text-muted">
              • {task.payNote.replaceAll(" · ", " • ")}
            </span>
          </div>
        </FindTaskCardRow>
        <FindTaskCardRow iconSrc={iconSrc["order-clock"]} label={task.scheduleLabel}>
          {task.schedule}
        </FindTaskCardRow>
        <FindTaskCardRow iconSrc={iconSrc["order-location"]} label={task.areaLabel}>
          {task.area}
        </FindTaskCardRow>
      </ul>
      <PetActions task={task} onAccepted={onAccepted} />
    </>
  );
}

/**
 * @param {{ mode: "repair", job?: ReturnType<typeof import("@/services/orders").mapRepairOrderGroupToJob>, task?: never, onAccepted?: never } | { mode: "pet", task: ReturnType<typeof import("@/services/orders").mapPetOrderGroupToTask>, job?: never, onAccepted?: () => void }} props
 */
export function FindTaskCard(props) {
  return (
    <article className="overflow-hidden rounded-xl border border-[#c6ccd2] bg-white p-4">
      {props.mode === "repair" ? (
        <RepairCardBody job={props.job ?? repairJob} />
      ) : (
        <PetCardBody task={props.task} onAccepted={props.onAccepted} />
      )}
    </article>
  );
}