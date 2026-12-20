type Daemon = "A" | "B";
type Phase = "idle" | "starting" | "serving" | "stopping";

let locked = false;
let phase: Record<Daemon, Phase> = { A: "idle", B: "idle" };
let socket: Daemon | "" = "";

export function acquire(daemon: Daemon) {
  if (locked) return;
  locked = true;
  phase[daemon] = "starting";
}

export function publish(daemon: Daemon) {
  if (phase[daemon] !== "starting") return;
  socket = daemon;
  phase[daemon] = "serving";
}

export function shutdown(daemon: Daemon) {
  if (phase[daemon] !== "serving") return;
  socket = "";
  phase[daemon] = "stopping";
}

export function exit(daemon: Daemon) {
  if (phase[daemon] === "idle") return;
  phase[daemon] = "idle";
  locked = false;
}

export const singleDaemon = () => phase.A === "idle" || phase.B === "idle";
export const lockMatchesOwner = () => locked === (phase.A !== "idle" || phase.B !== "idle");
export const servingDaemonIsPublished = () =>
  (phase.A !== "serving" || socket === "A") && (phase.B !== "serving" || socket === "B");
