import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { ObjectiveItems } from "./ObjectiveItems";
import type { Objective } from "../types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const objective = { id: "o", type: "giveItem", description: "", itemIds: ["a".repeat(24)] } as unknown as Objective;

describe("ObjectiveItems : clic sur un objet", () => {
  const render = async (onOpenItem?: (id: string) => void) => {
    const host = document.createElement("div");
    await act(async () => createRoot(host).render(<ObjectiveItems objective={objective} itemIcons={{}} itemNames={{}} onOpenItem={onOpenItem} />));
    return host;
  };
  it("appelle onOpenItem avec l'id", async () => {
    const open = vi.fn();
    const host = await render(open);
    await act(async () => host.querySelector("button")!.click());
    expect(open).toHaveBeenCalledWith("a".repeat(24));
  });
  it("sans onOpenItem, pas de bouton", async () => {
    expect((await render()).querySelector("button")).toBeNull();
  });
});
