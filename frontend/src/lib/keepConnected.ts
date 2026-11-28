import { HubConnectionState, type HubConnection, type IRetryPolicy } from "@microsoft/signalr";

export const QUICK_RETRY_MS = [0, 1000, 3000, 5000, 10000];
export const SLOW_RETRY_MS = 10_000;
/** Added at random to every retry, so all phones do not come back at the same instant after a server restart. */
export const RETRY_SPREAD_MS = 2_000;

const spread = () => Math.random() * RETRY_SPREAD_MS;

/** The library's quick retries after a drop. When they run out it closes the connection, and keepConnected takes over. */
export const quickRetryPolicy: IRetryPolicy = {
  nextRetryDelayInMilliseconds: ({ previousRetryCount }) =>
    previousRetryCount < QUICK_RETRY_MS.length ? QUICK_RETRY_MS[previousRetryCount] + spread() : null,
};

type Hub = Pick<HubConnection, "start" | "stop" | "state" | "onclose">;

interface Listeners {
  onLive: () => void;
  onDown: () => void;
  /** Reloads the room over HTTP: catches up on missed changes and notices a sign-in the server no longer accepts. */
  resync: () => void;
}

/**
 * Starts the hub and keeps trying for as long as the screen is open: after a failed start and after the connection
 * closes. When the network returns or the player comes back to the tab it reloads the room at once, and reconnects at
 * once too unless the quick retries are still running. Returns the function that ends it.
 */
export function keepConnected(hub: Hub, { onLive, onDown, resync }: Listeners): () => void {
  let isEnded = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  async function connect() {
    if (isEnded || hub.state !== HubConnectionState.Disconnected) return;
    clearTimeout(retryTimer);
    try {
      await hub.start();
      onLive();
    } catch {
      // No signal or a sleeping server is expected here; the screen says so and we try again.
      retryLater();
    }
  }

  function retryLater() {
    if (isEnded) return;
    onDown();
    clearTimeout(retryTimer);
    retryTimer = setTimeout(resyncAndConnect, SLOW_RETRY_MS + spread());
  }

  function resyncAndConnect() {
    resync();
    void connect();
  }

  // A phone that slept may hold a dead connection that still looks open, so reload even when the hub seems fine.
  function wake() {
    if (document.visibilityState !== "hidden") resyncAndConnect();
  }

  hub.onclose(retryLater);
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  void connect();

  return () => {
    isEnded = true;
    clearTimeout(retryTimer);
    window.removeEventListener("online", wake);
    document.removeEventListener("visibilitychange", wake);
    if (hub.state !== HubConnectionState.Disconnected) void hub.stop();
  };
}
