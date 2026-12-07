import { catatAudit } from "@/lib/lab.server";

async function pastikanAdmin(base44) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "admin")) {
    throw Object.assign(new Error("Hanya admin yang dapat mengelola pengguna"), { status: 403 });
  }
  return me;
}

export async function daftarPengguna(base44) {
  await pastikanAdmin(base44);
  const users = await base44.asServiceRole.entities.User.list();
  return (Array.isArray(users) ? users : users?.items || [])
    .map((u) => ({
      id: u.id,
      email: u.email,
      full_name: u.full_name || "",
      role: u.role || "user",
      lab_role: u.lab_role || "",
      created_date: u.created_date || null,
    }))
    .sort((a, b) => String(a.email).localeCompare(String(b.email)));
}

export async function setPeranLaboratorium(base44, { userId, lab_role }) {
  const me = await pastikanAdmin(base44);
  if (!userId) throw new Error("Pengguna tidak ditemukan");
  const svc = base44.asServiceRole;
  const lama = await svc.entities.User.get(userId);
  await svc.entities.User.update(userId, { lab_role });
  await catatAudit(svc, {
    tabel: "User",
    record_id: userId,
    aksi: "update",
    data_lama: { email: lama?.email, lab_role: lama?.lab_role || "" },
    data_baru: { email: lama?.email, lab_role },
    user_email: me.email,
  });
  return { ok: true };
}

export async function undangPengguna(base44, { email, lab_role, full_name }) {
  const me = await pastikanAdmin(base44);
  const svc = base44.asServiceRole;
  // Server sendiri tidak mengirim email undangan: akun langsung dibuat dengan password sementara
  // yang diserahkan admin ke pengguna. Pengguna wajib menggantinya saat login pertama.
  const hasil = await svc.users.inviteUser(email, "user");
  const perubahan = {};
  if (lab_role) perubahan.lab_role = lab_role;
  if (full_name) perubahan.full_name = full_name;
  if (Object.keys(perubahan).length) await svc.entities.User.update(hasil.user.id, perubahan);

  await catatAudit(svc, {
    tabel: "User",
    record_id: hasil.user.id,
    aksi: "create",
    data_lama: null,
    data_baru: { email: hasil.email, lab_role, full_name: full_name || "" },
    user_email: me.email,
  });

  return { ok: true, peran_terpasang: true, email: hasil.email, password_sementara: hasil.temporary_password };
}

export async function resetPasswordPengguna(base44, { userId }) {
  const me = await pastikanAdmin(base44);
  const svc = base44.asServiceRole;
  const hasil = await svc.users.resetUserPassword(userId);
  await catatAudit(svc, {
    tabel: "User",
    record_id: userId,
    aksi: "update",
    data_lama: null,
    data_baru: { email: hasil.email, reset_password: true },
    user_email: me.email,
  });
  return { ok: true, email: hasil.email, password_sementara: hasil.temporary_password };
}
