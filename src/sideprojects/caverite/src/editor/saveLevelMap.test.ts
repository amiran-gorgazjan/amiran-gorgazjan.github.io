import { describe, expect, it, vi } from "vitest";

import {
  LEVEL_EDITOR_SAVE_PATH,
  saveLevelMap,
} from "@/editor";

describe("saveLevelMap", () => {
  it("POSTs the Tiled document to the dev-server save path", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await saveLevelMap(
      {
        mapUrl: "/assets/maps/chapter-0/level1.json",
        json: { type: "map" },
      },
      fetchImpl,
    );

    expect(result).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe(LEVEL_EDITOR_SAVE_PATH);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      mapUrl: "/assets/maps/chapter-0/level1.json",
      json: { type: "map" },
    });
  });

  it("reports HTTP and network failures without throwing", async () => {
    const httpFail = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ message: "invalid map" }), { status: 400 }),
    );
    expect(await saveLevelMap({ mapUrl: "/x", json: {} }, httpFail)).toEqual({
      ok: false,
      message: "invalid map",
    });

    const networkFail = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    expect(await saveLevelMap({ mapUrl: "/x", json: {} }, networkFail)).toEqual({
      ok: false,
      message: "offline",
    });
  });
});
