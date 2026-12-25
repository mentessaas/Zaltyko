// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import NewEmailPage, { metadata } from "@/app/correo-nuevo/page";
import { OptimizedOwnerProfile } from "@/components/profiles/OptimizedOwnerProfile";
import { ProfileEditForm } from "@/components/profiles/ProfileEditForm";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/components/profiles/ProfileTabs", () => ({ ProfileTabs: () => <p>Los formularios de la cuenta</p> }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the email of the profile", () => {
  it("says that the new one waits for its mailbox and shows the one of today", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ ok: true, data: { name: "Marta", email: "marta@example.test", emailChangeRequested: true } })
    );
    vi.stubGlobal("fetch", fetchMock);
    const onUpdated = vi.fn();
    const onCancel = vi.fn();
    render(
      <ProfileEditForm
        user={{ id: "user-1", email: "marta@example.test" } as never}
        profile={{ id: "profile-1", name: "Marta" } as never}
        onUpdated={onUpdated}
        onCancel={onCancel}
      />
    );
    const field = screen.getByLabelText("Correo electrónico") as HTMLInputElement;
    fireEvent.change(field, { target: { value: "nueva@example.test" } });
    expect(screen.getByText(/Hasta que lo confirmes, sigues entrando con la de siempre/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Hemos escrito a nueva@example.test"));
    expect(field.value).toBe("marta@example.test");
    expect(screen.queryByText("Perfil actualizado correctamente")).toBeNull();
    // It loads the page again and the message would be gone.
    expect(onUpdated).not.toHaveBeenCalled();
  });

  it("tells her to wait after too many attempts", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ message: "Demasiadas requests." }, { status: 429 })));
    render(
      <ProfileEditForm
        user={{ id: "user-1", email: "marta@example.test" } as never}
        profile={{ id: "profile-1", name: "Marta" } as never}
      />
    );
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "nueva@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Espera unos minutos/);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it.each([
    ["her own profile", "user-1", undefined, 1],
    ["the profile of somebody else", "user-2", "profile-2", 0],
  ])("shows the forms of the account in %s", (_name, owner, targetProfileId, forms) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true, data: {} })));
    render(
      <OptimizedOwnerProfile
        user={{ id: "user-1", email: "marta@example.test" } as never}
        profile={{ id: "profile", userId: owner, name: "Marta", role: "owner" } as never}
        academies={[]}
        defaultAcademyId={null}
        targetProfileId={targetProfileId}
      />
    );
    expect(screen.queryAllByText("Los formularios de la cuenta")).toHaveLength(forms);
  });

  it.each([
    [{}, "Ya tienes tu correo nuevo"],
    [{ falta: "1" }, "Falta el otro correo"],
    [{ error: "1" }, "Este enlace ya no sirve"],
  ])("tells how it went at the end of the link (%j)", async (searchParams, title) => {
    render(await NewEmailPage({ searchParams: Promise.resolve(searchParams) }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
    expect(screen.getByRole("link", { name: "Ir a mi club" }).getAttribute("href")).toBe("/auth/login");
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
