import { describe, expect, it, vi } from "vitest";

import { createLevelMap, LEVEL_EDITOR_CREATE_PATH } from "@/editor";

describe("createLevelMap", () => {
  it("POSTs to the dev-server create path and returns the new map URL", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          mapUrl: "/assets/maps/chapter-1/level6.json",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await createLevelMap(fetchImpl);

    expect(result).toEqual({
      ok: true,
      mapUrl: "/assets/maps/chapter-1/level6.json",
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe(LEVEL_EDITOR_CREATE_PATH);
    expect(init?.method).toBe("POST");
  });

  it("reports HTTP and network failures without throwing", async () => {
    const httpFail = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ message: "disk full" }), { status: 500 }),
    );
    expect(await createLevelMap(httpFail)).toEqual({
      ok: false,
      message: "disk full",
    });

    const networkFail = vi.fn<typeof fetch>().mockRejectedValue(
      new Error("offline"),
    );
    expect(await createLevelMap(networkFail)).toEqual({
      ok: false,
      message: "offline",
    });
  });
});
