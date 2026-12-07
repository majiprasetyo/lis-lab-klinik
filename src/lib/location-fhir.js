// Bentuk resource FHIR Location untuk pendaftaran unit laboratorium.
// Dipakai bersama oleh dialog (pratinjau) dan server (POST) — aman di browser.
export const PHYSICAL_TYPE_SYSTEM = "http://terminology.hl7.org/CodeSystem/location-physical-type";
export const ADMIN_CODE_URL = "https://fhir.kemkes.go.id/r4/StructureDefinition/administrativeCode";

export function systemIdentifier(orgId) {
  return `http://sys-ids.kemkes.go.id/location/${orgId || "{ORG_ID}"}`;
}

/** Isian awal yang dapat diubah seluruhnya pada formulir. */
export function isianLocationBawaan(orgId = "") {
  return {
    name: "Laboratorium Klinik UPTD Labkes Kab. Purwakarta",
    description:
      "Ruang Laboratorium Klinik UPTD Laboratorium Kesehatan Kabupaten Purwakarta",
    status: "active",
    mode: "instance",
    physical_type_system: PHYSICAL_TYPE_SYSTEM,
    physical_type_code: "ro",
    physical_type_display: "Room",
    identifier_system: systemIdentifier(orgId),
    identifier_value: "LAB-KLINIK",
    address_use: "work",
    address_line: "Jl. Kapten Halim No.1",
    address_city: "Purwakarta",
    address_postal: "41111",
    address_country: "ID",
    adm_province: "32",
    adm_city: "3214",
    adm_district: "321401",
    adm_village: "3214011001",
    adm_rt: "",
    adm_rw: "",
    longitude: 107.4441584,
    latitude: -6.5605676,
    altitude: 0,
  };
}

function angka(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function t(v) {
  return String(v ?? "").trim();
}

export function bentukLocation(isian, orgId = "") {
  const resource = {
    resourceType: "Location",
    identifier: [
      {
        system: t(isian.identifier_system) || systemIdentifier(orgId),
        value: t(isian.identifier_value),
      },
    ],
    status: t(isian.status) || "active",
    mode: t(isian.mode) || "instance",
    name: t(isian.name),
    description: t(isian.description),
    physicalType: {
      coding: [
        {
          system: t(isian.physical_type_system) || PHYSICAL_TYPE_SYSTEM,
          code: t(isian.physical_type_code),
          display: t(isian.physical_type_display),
        },
      ],
    },
    managingOrganization: { reference: `Organization/${orgId}` },
  };

  const adm = [
    ["province", isian.adm_province],
    ["city", isian.adm_city],
    ["district", isian.adm_district],
    ["village", isian.adm_village],
    ["rt", isian.adm_rt],
    ["rw", isian.adm_rw],
  ]
    .map(([url, v]) => ({ url, valueCode: t(v) }))
    .filter((e) => e.valueCode);

  const alamat = { use: t(isian.address_use) || "work" };
  const baris = t(isian.address_line);
  if (baris) alamat.line = [baris];
  if (t(isian.address_city)) alamat.city = t(isian.address_city);
  if (t(isian.address_postal)) alamat.postalCode = t(isian.address_postal);
  if (t(isian.address_country)) alamat.country = t(isian.address_country);
  if (adm.length) alamat.extension = [{ url: ADMIN_CODE_URL, extension: adm }];
  resource.address = alamat;

  const posisi = {};
  const lon = angka(isian.longitude);
  const lat = angka(isian.latitude);
  const alt = angka(isian.altitude);
  if (lon !== null) posisi.longitude = lon;
  if (lat !== null) posisi.latitude = lat;
  if (alt !== null) posisi.altitude = alt;
  if (Object.keys(posisi).length) resource.position = posisi;

  return resource;
}