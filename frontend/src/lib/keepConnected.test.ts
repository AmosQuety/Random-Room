import { HubConnectionState } from "@microsoft/signalr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepConnected, QUICK_RETRY_MS, quickRetryPolicy, RETRY_SPREAD_MS, SLOW_RETRY_MS } from "./keepConnected";

const ONE_RETRY_MS = SLOW_RETRY_MS + RETRY_SPREAD_MS;

/** A hub whose start fails while the network is down. */
function fakeHub() {
  let closed = () => {};
  const hub = {
    isNetworkUp: true,
    state: HubConnectionState.Disconnected as HubConnectionState,
    start: vi.fn(async () => {
      if (!hub.isNetworkUp) throw new Error("offline");
      hub.state = HubConnectionState.Connected;
    }),
    stop: vi.fn(async () => {
      hub.state = HubConnectionState.Disconnected;
    }),
    onclose: (callback: () => void) => {
      closed = callback;
    },
    drop() {
      hub.isNetworkUp = false;
      hub.state = HubConnectionState.Disconnected;
      closed();
    },
  };
  return hub;
}

function connectWith(hub: ReturnType<typeof fakeHub>) {
  const listeners = { onLive: vi.fn(), onDown: vi.fn(), resync: vi.fn() };
  return { ...listeners, disconnect: keepConnected(hub, listeners) };
}

describe("quickRetryPolicy", () => {
  afterEach(() => void vi.restoreAllMocks());

  const delayAfter = (previousRetryCount: number) =>
    quickRetryPolicy.nextRetryDelayInMilliseconds({ previousRetryCount, elapsedMilliseconds: 0, retryReason: new Error("lost") });

  it("spreads every quick retry, the first included, and then gives way", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);

    const delays = QUICK_RETRY_MS.map((_, attempt) => delayAfter(attempt));

    expect(delays).toEqual(QUICK_RETRY_MS.map((delay) => delay + RETRY_SPREAD_MS / 2));
    expect(delayAfter(QUICK_RETRY_MS.length)).toBeNull();
  });
});

describe("keepConnected", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("keeps retrying a failed first connection until it succeeds", async () => {
    const hub = fakeHub();
    hub.isNetworkUp = false;
    const room = connectWith(hub);

    await vi.advanceTimersByTimeAsync(ONE_RETRY_MS * 20);
    expect(room.onLive).not.toHaveBeenCalled();
    hub.isNetworkUp = true;
    await vi.advanceTimersByTimeAsync(ONE_RETRY_MS);

    expect(room.onLive).toHaveBeenCalledTimes(1);
    room.disconnect();
  });

  it("reconnects after the connection closes, reloading the room on each try", async () => {
    const hub = fakeHub();
    const room = connectWith(hub);
    await vi.advanceTimersByTimeAsync(0);

    hub.drop();
    await vi.advanceTimersByTimeAsync(ONE_RETRY_MS * 3);
    expect(room.onDown).toHaveBeenCalled();
    expect(room.resync.mock.calls.length).toBeGreaterThanOrEqual(2);
    hub.isNetworkUp = true;
    await vi.advanceTimersByTimeAsync(ONE_RETRY_MS);

    expect(hub.state).toBe(HubConnectionState.Connected);
    room.disconnect();
  });

  it("connects at once when the network returns, without waiting for the next retry", async () => {
    const hub = fakeHub();
    hub.isNetworkUp = false;
    const room = connectWith(hub);
    await vi.advanceTimersByTimeAsync(0);

    hub.isNetworkUp = true;
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);

    expect(room.onLive).toHaveBeenCalledTimes(1);
    room.disconnect();
  });

  it("reloads the room when the player returns to a connection that still looks open", async () => {
    const hub = fakeHub();
    const room = connectWith(hub);
    await vi.advanceTimersByTimeAsync(0);

    document.dispatchEvent(new Event("visibilitychange"));

    expect(room.resync).toHaveBeenCalledTimes(1);
    expect(hub.start).toHaveBeenCalledTimes(1);
    room.disconnect();
  });

  it("does not start a second connection while one is still starting", async () => {
    const hub = fakeHub();
    hub.start.mockImplementation(() => {
      hub.state = HubConnectionState.Connecting;
      return new Promise<void>(() => {});
    });
    const room = connectWith(hub);

    window.dispatchEvent(new Event("online"));
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(ONE_RETRY_MS * 3);

    expect(hub.start).toHaveBeenCalledTimes(1);
    room.disconnect();
  });

  it("schedules no retry when the screen closes while a connection is starting", async () => {
    const hub = fakeHub();
    let failStart = () => {};
    hub.start.mockImplementation(() => {
      hub.state = HubConnectionState.Connecting;
      return new Promise<void>((_, reject) => {
        failStart = () => reject(new Error("stopped"));
      });
    });
    const room = connectWith(hub);

    room.disconnect();
    failStart();
    await vi.advanceTimersByTimeAsync(ONE_RETRY_MS * 3);

    expect(hub.stop).toHaveBeenCalledTimes(1);
    expect(room.onDown).not.toHaveBeenCalled();
    expect(hub.start).toHaveBeenCalledTimes(1);
  });

  it("stops trying once the screen is closed", async () => {
    const hub = fakeHub();
    hub.isNetworkUp = false;
    const room = connectWith(hub);
    await vi.advanceTimersByTimeAsync(0);

    room.disconnect();
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(ONE_RETRY_MS * 3);

    expect(hub.start).toHaveBeenCalledTimes(1);
    expect(room.resync).not.toHaveBeenCalled();
  });
});
