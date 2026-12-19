import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { archiveAccount, createAccount, deleteAccount, resetTwoFactor, restoreAccount } from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireSuperAdmin: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

const userId = "00000000-0000-4000-8000-000000000002";
const lookup = vi.fn();
const write = vi.fn();
const update = vi.fn();
const listFactors = vi.fn();
const deleteFactor = vi.fn();
const updateUserById = vi.fn();
const deleteUser = vi.fn();
const createUser = vi.fn();
const adminRpc = vi.fn();
const insert = vi.fn();
const rpc = vi.fn();
const signers = vi.fn();
const error = { message: "Auth unavailable" };

beforeEach(() => {
  vi.resetAllMocks();
  lookup.mockResolvedValue({ data: { archived_at: "2026-11-11T03:00:00Z" }, error: null });
  write.mockResolvedValue({ data: { user_id: userId }, error: null });
  update.mockReturnValue({ eq: () => ({
    select: () => Promise.resolve({ data: [{ user_id: userId }], error: null }),
    eq: () => ({ select: () => ({ maybeSingle: write }) }),
    is: () => ({ select: () => ({ maybeSingle: write }) }),
  }) });
  vi.mocked(requireSuperAdmin).mockResolvedValue({
    userId: "super-admin",
    supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: lookup }), maybeSingle: signers }), update, insert }), rpc },
  } as unknown as Awaited<ReturnType<typeof requireSuperAdmin>>);
  vi.mocked(createAdminClient).mockReturnValue({
    auth: { admin: { mfa: { listFactors, deleteFactor }, updateUserById, deleteUser, createUser } },
    rpc: adminRpc,
  } as unknown as ReturnType<typeof createAdminClient>);
  listFactors.mockResolvedValue({ data: { factors: [{ id: "totp" }] }, error: null });
  deleteFactor.mockResolvedValue({ error: null });
  updateUserById.mockResolvedValue({ error: null });
  deleteUser.mockResolvedValue({ error: null });
  adminRpc.mockResolvedValue({ error: null });
  rpc.mockResolvedValue({ data: [], error: null });
  signers.mockResolvedValue({ data: { approved_by: null, prepared_by: null }, error: null });
});

describe("account changes", () => {
  it("keeps the archive and retries a failed Auth ban", async () => {
    lookup.mockResolvedValueOnce({ data: { archived_at: null }, error: null });
    updateUserById.mockResolvedValueOnce({ error });
    expect(await archiveAccount(userId)).toMatchObject({ error: expect.stringContaining("Account archived") });
    expect(write).toHaveBeenCalledOnce();
    expect(await archiveAccount(userId)).toHaveProperty("ok");
    expect(write).toHaveBeenCalledOnce();
    expect(updateUserById).toHaveBeenCalledTimes(2);
  });

  it("does not call Auth if the archive update matched no account", async () => {
    lookup.mockResolvedValueOnce({ data: { archived_at: null }, error: null });
    write.mockResolvedValueOnce({ data: null, error: null });
    expect(await archiveAccount(userId)).toHaveProperty("error");
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it.each(["clear", "list", "delete", "unban"])("keeps the account archived after a failed %s and retries", async (step) => {
    const operation = { clear: adminRpc, list: listFactors, delete: deleteFactor, unban: updateUserById }[step]!;
    operation.mockResolvedValueOnce({ error });
    expect(await restoreAccount(userId)).toMatchObject({ error: expect.stringContaining("still archived") });
    expect(update).not.toHaveBeenCalled();

    expect(await restoreAccount(userId)).toHaveProperty("ok");
    expect(update).toHaveBeenCalledWith({ archived_at: null });
    expect(deleteFactor.mock.invocationCallOrder.at(-1)!).toBeLessThan(updateUserById.mock.invocationCallOrder.at(-1)!);
    expect(updateUserById.mock.invocationCallOrder.at(-1)!).toBeLessThan(update.mock.invocationCallOrder[0]);
  });

  it("reports a failed factor removal during reset", async () => {
    deleteFactor.mockResolvedValueOnce({ error });
    expect(await resetTwoFactor(userId)).toHaveProperty("error");
    expect(await resetTwoFactor(userId)).toHaveProperty("ok");
  });

  it("clears the password and open sign-ins before the second step on reset (ACC-9)", async () => {
    expect(await resetTwoFactor(userId)).toHaveProperty("ok");
    expect(adminRpc).toHaveBeenCalledWith("clear_password_and_sessions", { p_user_id: userId });
    expect(adminRpc.mock.invocationCallOrder[0]).toBeLessThan(deleteFactor.mock.invocationCallOrder[0]);
  });

  it("keeps the second step when the password can't be cleared", async () => {
    adminRpc.mockResolvedValueOnce({ error });
    expect(await resetTwoFactor(userId)).toHaveProperty("error");
    expect(deleteFactor).not.toHaveBeenCalled();
  });
});

describe("adding an account", () => {
  const form = new FormData();
  form.set("email", "new@example.test");
  form.set("displayName", "New Admin");
  form.set("roleId", "00000000-0000-4000-a000-000000000002");
  form.set("notEmployee", "on");

  beforeEach(() => {
    lookup.mockResolvedValue({ data: null, error: null });
    createUser.mockResolvedValue({ data: { user: { id: userId } }, error: null });
    adminRpc.mockResolvedValue({ error: null });
    insert.mockResolvedValue({ error: null });
  });

  it("clears the random password Auth gives it (ACC-2)", async () => {
    await expect(createAccount({}, form)).rejects.toThrow("NEXT_REDIRECT");
    expect(adminRpc).toHaveBeenCalledWith("clear_generated_password", { p_user_id: userId });
    expect(insert).toHaveBeenCalledOnce();
  });

  it("removes the sign-in identity when the password can't be cleared", async () => {
    adminRpc.mockResolvedValueOnce({ error });
    expect(await createAccount({}, form)).toMatchObject({ error: expect.stringContaining("Couldn't create the account") });
    expect(deleteUser).toHaveBeenCalledWith(userId);
    expect(insert).not.toHaveBeenCalled();
  });

  it("says the sign-in was left behind when it can't be removed either", async () => {
    adminRpc.mockResolvedValueOnce({ error });
    deleteUser.mockResolvedValueOnce({ error });
    expect(await createAccount({}, form)).toMatchObject({ error: expect.stringContaining("left behind") });
    expect(insert).not.toHaveBeenCalled();
  });
});

describe("deleting an archived account", () => {
  const id = "6f1c2b9e-3d4a-4e5f-8a7b-1c2d3e4f5a6b";

  it("deletes an archived account nothing refers to", async () => {
    expect(await deleteAccount(id)).toHaveProperty("ok");
    expect(deleteUser).toHaveBeenCalledWith(id, false);
    // REC-4: the row names who asked before Auth removes it.
    expect(update).toHaveBeenCalledWith({ delete_requested_by: "super-admin" });
    expect(update.mock.invocationCallOrder[0]).toBeLessThan(deleteUser.mock.invocationCallOrder[0]);
  });

  it("refuses an active account without calling Auth", async () => {
    lookup.mockResolvedValueOnce({ data: { archived_at: null }, error: null });
    expect(await deleteAccount(id)).toMatchObject({ error: expect.stringContaining("Archive the account") });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("soft-deletes an account that did things and keeps its row", async () => {
    rpc.mockResolvedValueOnce({ data: [id], error: null });
    expect(await deleteAccount(id)).toHaveProperty("ok");
    expect(deleteUser).toHaveBeenCalledWith(id, true);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ email: `deleted:${id}`, role_id: null, employee_id: null }));
  });

  it("refuses a payslip signatory without calling Auth", async () => {
    signers.mockResolvedValueOnce({ data: { approved_by: id, prepared_by: null }, error: null });
    expect(await deleteAccount(id)).toMatchObject({ error: expect.stringContaining("signs payslips") });
    expect(deleteUser).not.toHaveBeenCalled();
  });
});
