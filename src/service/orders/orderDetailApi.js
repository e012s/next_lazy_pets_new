import api from "@/lib/api/Axios";
import { getAssignment } from "@/service/mock/assignments";
import { getTask } from "@/service/mock/tasks";
import { repairJob } from "@/service/mock/repair";
import {
  resolveOrderDetail,
  resolveMyOrderDetailLayout,
} from "@/service/orders/detailModel";

/** Workspace detail (not wired yet). */
export const ORDER_DETAIL_ENDPOINT = "retrieve_third_party_order_detail";

/**
 * @typedef {"pool" | "assigned" | "completed"} OrderDetailPhase
 * @typedef {object} OrderDetailPayload
 * @property {string} orderId
 * @property {OrderDetailPhase} phase
 * @property {1 | 2} [service] 1 repair / 2 pet
 * @property {string} [layout] repair | boarding | pet | walkPackage | default
 * @property {object} [model] pool UI model (`resolveOrderDetail`)
 * @property {object} [assignment] my-orders mock row (until API maps)
 */

/**
 * Load order detail by id only. Type/service come from API `data` later.
 * @param {string | number} orderId
 * @returns {Promise<{ status: boolean; message?: string; data?: OrderDetailPayload }>}
 */
export async function fetchOrderDetail(orderId) {
  const id = String(orderId ?? "").trim();
  if (!id) return { status: false, message: "無效訂單" };

  const live = await fetchOrderDetailFromWorkspace(id);
  if (live?.status) return live;

  return fetchOrderDetailFromMock(id);
}

async function fetchOrderDetailFromWorkspace(id) {
  try {
    const res = await api.post(ORDER_DETAIL_ENDPOINT, { order_id: id });
    const body = res?.data;
    if (body?.status !== true || !body.data) return null;
    return normalizeWorkspaceOrderDetail(id, body.data);
  } catch {
    return null;
  }
}

/** @param {object} raw workspace `data` — shape TBD */
function normalizeWorkspaceOrderDetail(orderId, raw) {
  const service = raw.service != null ? Number(raw.service) : undefined;
  const phase =
    raw.phase === "assigned" || raw.phase === "completed" || raw.phase === "pool"
      ? raw.phase
      : raw.is_assigned
        ? "assigned"
        : "pool";

  return {
    status: true,
    data: {
      orderId,
      phase,
      service: service === 1 || service === 2 ? service : undefined,
      layout: inferLayout(raw, service),
      raw,
    },
  };
}

function inferLayout(raw, service) {
  if (typeof raw.layout === "string") return raw.layout;
  if (service === 1) return "repair";
  const kind = String(raw.kind ?? raw.pet_kind ?? "").toLowerCase();
  if (kind === "boarding") return "boarding";
  if (kind === "groom") return "groom";
  return "pet";
}

function fetchOrderDetailFromMock(id) {
  const assignment = getAssignment(id);
  if (assignment) {
    return {
      status: true,
      data: {
        orderId: id,
        phase: assignment.status === "done" ? "completed" : "assigned",
        service: assignment.kind === "repair" ? 1 : 2,
        layout: resolveMyOrderDetailLayout(assignment),
        assignment,
      },
    };
  }

  if (id === repairJob.id) {
    const model = resolveOrderDetail("repair", id);
    if (!model) return { status: false, message: "找不到這張訂單" };
    return {
      status: true,
      data: {
        orderId: id,
        phase: "pool",
        service: 1,
        layout: "repair",
        model,
      },
    };
  }

  const task = getTask(id);
  if (task) {
    const layout = task.kind === "boarding" ? "boarding" : "pet";
    const model = resolveOrderDetail(
      task.kind === "boarding" ? "boarding" : "pet",
      id,
    );
    if (!model) return { status: false, message: "找不到這張訂單" };
    return {
      status: true,
      data: {
        orderId: id,
        phase: "pool",
        service: 2,
        layout,
        model,
      },
    };
  }

  return { status: false, message: "找不到這張訂單" };
}