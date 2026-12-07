// Request causality is local to the tab. No DOM event or form value is sent.
import "zone.js";

type Kind = "page" | "manual" | "filter" | "poll";
type Action = Readonly<{ id: string; kind: Kind; page: string; hint: string }>;
const contextKey = "ops.audit.action";

function makeAction(kind: Kind, page: string, hint = ""): Action {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)));
  id[6] = (id[6] & 15) | 64;
  id[8] = (id[8] & 63) | 128;
  const hex = id.map((n) => n.toString(16).padStart(2, "0")).join("");
  return {
    kind,
    page,
    hint,
    id: [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20),
    ].join("-"),
  };
}

let routeKey = "";
let pageAction = makeAction("page", "/");
let view = pageAction;
let navigationAction = pageAction;
const eventActions = new WeakMap<Event, Action>();
const scheduled = new WeakMap<Task, Action>();

export function auditNavigation(key: string, template: string, search = "", queryChange = false) {
  if (routeKey !== key) {
    routeKey = key;
    const tab = template === "/rbac-center" ? new URLSearchParams(search).get("tab") : "";
    const hint = tab && ["roles","routes","permissions","endpoints","overview"].includes(tab) ? tab : "";
    // Filters, pagination and detail drawers can update the URL on the same page.
    // React Router must render them under the action that caused that update.
    if (queryChange && pageAction.page === template && pageAction.hint === hint) {
      navigationAction = view;
      return;
    }
    pageAction = makeAction("page", template, hint);
    navigationAction = pageAction;
    view = pageAction;
  }
}

function current(): Action {
  return (Zone.current.get(contextKey) as Action | undefined) ?? view;
}
export function actionHeaders() {
  const a = current();
  return {
    "X-Action-ID": a.id,
    "X-Action-Kind": a.kind,
    "X-Action-Page": a.page,
    ...(a.hint ? { "X-Action-Hint": a.hint } : {}),
  };
}

function intent(event: Event): Action | undefined {
  const cached = eventActions.get(event);
  if (cached) return cached;
  const target = event.target;
  if (!(target instanceof Element)) return;
  let kind: Kind;
  if (
    event.type === "submit" ||
    event.type === "change" ||
    event.type === "input" ||
    (event.type === "click" &&
      target.closest(
        '[role="option"],.ant-select-item-option,.ant-pagination-item,.ant-pagination-prev,.ant-pagination-next,button[type="submit"]',
      ))
  ) {
    kind = "filter";
  } else if (
    event.type === "click" &&
    target.closest('button,a,[role="button"],[role="menuitem"],[role="tab"]')
  ) {
    kind = "manual";
  } else if (
    event.type === "keydown" &&
    (event as KeyboardEvent).key === "Enter"
  ) {
    kind = target.closest("form") ? "filter" : "manual";
  } else return;
  const pdf = target.closest("[data-audit-export]")?.getAttribute("data-audit-export");
  const hint = pdf === "pdf-one" || pdf === "pdf-all" ? pdf : pageAction.hint;
  const a = makeAction(kind, pageAction.page, hint);
  view = a;
  eventActions.set(event, a);
  return a;
}

// Capture each async continuation at scheduling time. React Query and useRequest
// both schedule polling with setInterval; each tick starts an independent action.
const runtime = Zone.current.fork({
  name: "ops-audit",
  onScheduleTask(delegate, _zone, target, task) {
    if (task.type !== "eventTask") scheduled.set(task, current());
    return delegate.scheduleTask(target, task);
  },
  onInvokeTask(delegate, _zone, target, task, receiver, args) {
    const event = args?.[0];
    const action = event instanceof Event ? intent(event) : scheduled.get(task);
    const invoke = () => delegate.invokeTask(target, task, receiver, args);
    return action
      ? target
          .fork({ name: "ops-action", properties: { [contextKey]: action } })
          .run(invoke)
      : invoke();
  },
});
export function runAsPoll<T>(callback: () => T): T {
  const action = makeAction("poll", pageAction.page, pageAction.hint);
  return runtime.fork({ name: "ops-poll", properties: { [contextKey]: action } }).run(callback);
}

export function startWithAudit<T>(start: () => T): T {
  // React can install listeners and React Query timers from a scheduler
  // MessageChannel outside our Zone. Capture intent before React dispatches.
  for (const type of ["click", "submit", "change", "input", "keydown"]) {
    document.addEventListener(type, intent, true);
  }
  const timers: Window = window;
  const interval = timers.setInterval.bind(timers);
  timers.setInterval = (callback: TimerHandler, delay?: number, ...args: unknown[]) => {
    if (typeof callback !== "function") return interval(callback, delay, ...args);
    return interval(function (this: Window, ...values: unknown[]) {
      return runAsPoll(() => callback.apply(this, values));
    }, delay, ...args);
  };
  return runtime.run(start);
}

// React Router commits navigation after lazy page modules resolve. Run the
// subscriber that mounts the new route with that route's own action.
export function enterAuditPage<T>(render: () => T): T {
  return runtime
    .fork({ name: "ops-page", properties: { [contextKey]: navigationAction } })
    .run(render);
}
