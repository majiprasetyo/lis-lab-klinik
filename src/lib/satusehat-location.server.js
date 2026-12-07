// Pendaftaran Location (unit laboratorium) ke SATUSEHAT: satu kali POST,
// selalu didahului pencarian agar tidak ada duplikat identifier.
import { auditedWrite } from "@/lib/lab.server";
import { LABEL_LINGKUNGAN as LABEL } from "@/lib/satusehat";
import { bentukLocation } from "@/lib/location-fhir";
import {
  bacaPengaturan,
  catatLog,
  daftar,
  fhirGet,
  fhirKirim,
  kredensial,
  mintaToken,
  pesanFhir,
  teks,
  wajibAdmin,
} from "@/lib/satusehat-api.server";

function orgIdAman(lingkungan) {
  try {
    return kredensial(lingkungan).orgId;
  } catch {
    return "";
  }
}

/** Lingkungan aktif dan ID organisasi (tanpa kredensial) untuk mengisi formulir. */
export async function infoDaftarLocation(base44) {
  const me = await base44.auth.me();
  wajibAdmin(me);
  const pengaturan = await bacaPengaturan(base44);
  return {
    lingkungan: pengaturan.lingkungan,
    lingkungan_label: LABEL[pengaturan.lingkungan],
    izin_production: pengaturan.izin_production,
    org_id: orgIdAman(pengaturan.lingkungan),
  };
}

function punyaIdentifier(entri, system, value) {
  const daftarId = Array.isArray(entri?.identifier) ? entri.identifier : [];
  return daftarId.some((i) => teks(i?.system) === system && teks(i?.value) === value);
}

async function simpanLocationId(base44, me, pengaturan, id, nama) {
  if (pengaturan.record_id) {
    await auditedWrite(base44, {
      tabel: "Setting",
      aksi: "update",
      id: pengaturan.record_id,
      me,
      data: {
        kunci: "laboratorium",
        satusehat_location_id: id,
        satusehat_location_nama: teks(nama),
      },
    });
    return;
  }
  await auditedWrite(base44, {
    tabel: "Setting",
    aksi: "create",
    me,
    data: {
      kunci: "laboratorium",
      satusehat_lingkungan: pengaturan.lingkungan,
      satusehat_location_id: id,
      satusehat_location_nama: teks(nama),
    },
  });
}

export async function daftarkanLocation(base44, { isian, konfirmasi }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  if (teks(konfirmasi).toUpperCase() !== "DAFTARKAN") {
    throw new Error("Ketik kata DAFTARKAN untuk melanjutkan pendaftaran");
  }

  const pengaturan = await bacaPengaturan(base44);
  const lingkungan = pengaturan.lingkungan;

  if (lingkungan === "production" && !pengaturan.izin_production) {
    throw new Error(
      "Pendaftaran Location ke Production diblokir: saklar izin Production masih mati"
    );
  }

  let kred;
  try {
    kred = kredensial(lingkungan);
  } catch (err) {
    await catatLog(base44, me, {
      lingkungan,
      resource: "Location",
      aksi: "kirim",
      status: "gagal",
      pesan_error: err.message,
    });
    throw err;
  }

  const resource = bentukLocation(isian, kred.orgId);
  const system = teks(resource.identifier?.[0]?.system);
  const value = teks(resource.identifier?.[0]?.value);

  let token;
  try {
    token = (await mintaToken(pengaturan, kred)).token;
  } catch (err) {
    await catatLog(base44, me, {
      lingkungan,
      resource: "Location",
      aksi: "kirim",
      status: "gagal",
      pesan_error: err.message,
    });
    throw err;
  }

  // Pencarian pendahuluan — baca saja.
  let cari;
  try {
    cari = await fhirGet(
      pengaturan,
      token,
      `Location?organization=${encodeURIComponent(kred.orgId)}`
    );
  } catch (err) {
    await catatLog(base44, me, {
      lingkungan,
      resource: "Location",
      aksi: "cari",
      status: "gagal",
      pesan_error: err.message,
    });
    throw err;
  }

  if (!cari.ok) {
    const pesan = pesanFhir(cari);
    await catatLog(base44, me, {
      lingkungan,
      resource: "Location",
      aksi: "cari",
      status: "gagal",
      http_status: cari.status,
      pesan_error: pesan,
    });
    throw new Error(pesan);
  }

  await catatLog(base44, me, {
    lingkungan,
    resource: "Location",
    aksi: "cari",
    status: "berhasil",
    http_status: cari.status,
    pesan_error: "",
  });

  const ada = daftar(cari.data).find((e) => punyaIdentifier(e, system, value));
  if (ada?.id) {
    return {
      ok: false,
      sudah_ada: true,
      id: teks(ada.id),
      nama: teks(ada.name),
      pesan: `Location dengan identifier ${value} pada ${system} sudah terdaftar (ID: ${teks(
        ada.id
      )}). Pendaftaran dibatalkan.`,
    };
  }

  // Satu kali POST.
  let hasil;
  try {
    hasil = await fhirKirim(pengaturan, token, "Location", resource);
  } catch (err) {
    await catatLog(base44, me, {
      lingkungan,
      resource: "Location",
      aksi: "kirim",
      status: "gagal",
      pesan_error: err.message,
    });
    throw err;
  }

  const id = teks(hasil.data?.id);
  const berhasil = hasil.ok && !!id;

  await catatLog(base44, me, {
    lingkungan,
    resource: "Location",
    aksi: "kirim",
    status: berhasil ? "berhasil" : "gagal",
    http_status: hasil.status || null,
    resource_id_satusehat: berhasil ? id : null,
    pesan_error: berhasil ? "" : pesanFhir(hasil),
  });

  if (!hasil.ok) throw new Error(pesanFhir(hasil));
  if (!id) throw new Error("SATUSEHAT tidak mengembalikan ID Location");

  await simpanLocationId(base44, me, pengaturan, id, isian.name);

  return {
    ok: true,
    id,
    nama: teks(isian.name),
    lingkungan,
    lingkungan_label: LABEL[lingkungan],
    disimpan: true,
  };
}