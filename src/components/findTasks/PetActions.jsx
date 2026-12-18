"use client";

import { navigate } from "@/library/navigation";
import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { orderDetailPath } from "@/services/functionService";
import { useAcceptOrder } from "@/hooks/useOrders";
import AcceptSuccess from "@/pages/tasks/AcceptSuccess";

const outlineBtn =
  "inline-flex h-11 w-full min-w-0 flex-1 items-center justify-center rounded-lg border border-brand bg-white px-4 text-field font-medium text-brand transition active:bg-[#f4fbfd] max-[375px]:flex-none";
const primaryBtn =
  "inline-flex h-11 w-full min-w-0 flex-1 items-center justify-center rounded-lg bg-brand px-4 text-field font-medium text-white transition active:bg-[#007a96] max-[375px]:flex-none";

/** @param {{ task: ReturnType<typeof import("@/services/orders").mapPetOrderGroupToTask>, onAccepted?: () => void }} props */
export function PetActions({ task, onAccepted }) {
  const { accept: acceptOrder, accepting, error: acceptError, accepted, clearAccepted } =
    useAcceptOrder();
  const live = Array.isArray(task.orderIds) && task.orderIds.length > 0;

  const [confirmOpen, setConfirmOpen] = useState(false);

  function accept() {
    if (live) acceptOrder(task.orderIds, task.kind);
    else navigate(`/tasks/${task.id}/accepted`, "replace");
  }

  return (
    <>
      {accepted ? (
        <AcceptSuccess
          success={accepted}
          onClose={() => {
            clearAccepted();
            onAccepted?.();
          }}
        />
      ) : null}
      <div className="mt-4 flex flex-row gap-3 max-[375px]:flex-col">
        <button type="button" className={outlineBtn} onClick={() => navigate(orderDetailPath(task.id))}>
          查看訂單詳情
        </button>
        <button
          type="button"
          className={primaryBtn}
          onClick={() => setConfirmOpen(true)}
          disabled={accepting}
          aria-busy={accepting}
        >
          接單
        </button>
      </div>
      {acceptError ? (
        <p role="alert" className="mt-2 text-center text-caption text-[#c0392b]">
          {acceptError}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirmOpen}
        title="確定接受此訂單？"
        description="接單後將為你保留此訂單，請準時提供服務。"
        confirmLabel="確定接單"
        busy={accepting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={async () => {
          await accept();
          setConfirmOpen(false);
        }}
      />
    </>
  );
}
