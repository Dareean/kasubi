import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const deviceToken = process.env.DEVICE_INGEST_TOKEN;

if (!supabaseUrl || !serviceRoleKey || !deviceToken) {
  throw new Error("Konfigurasi Supabase server dan token perangkat harus diatur di .env.local.");
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});
const coopId = "10000000-0000-4000-8000-000000000001";
const deviceSlug = "esp32-prototipe-01";
const namespace = Buffer.from("d3aed644b46d5e8ea7f1d544992e21ef", "hex");
const deviceUuidBytes = createHash("sha1").update(namespace).update(deviceSlug).digest();
deviceUuidBytes[6] = (deviceUuidBytes[6] & 0x0f) | 0x50;
deviceUuidBytes[8] = (deviceUuidBytes[8] & 0x3f) | 0x80;
const deviceHex = deviceUuidBytes.subarray(0, 16).toString("hex");
const deviceId = `${deviceHex.slice(0, 8)}-${deviceHex.slice(8, 12)}-${deviceHex.slice(12, 16)}-${deviceHex.slice(16, 20)}-${deviceHex.slice(20)}`;

function prompt(label, hidden = false) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      reject(new Error("Seed admin harus dijalankan dari terminal interaktif."));
      return;
    }
    process.stdout.write(label);
    if (!hidden) {
      const readline = createInterface({ input: process.stdin, output: process.stdout });
      readline.once("line", (answer) => {
        readline.close();
        resolve(answer.trim());
      });
      return;
    }

    let answer = "";
    process.stdin.setRawMode(true);
    process.stdin.resume();
    const onData = (chunk) => {
      const input = chunk.toString("utf8");
      if (input === "\u0003") {
        process.stdin.setRawMode(false);
        process.stdin.pause();
        process.stdin.off("data", onData);
        reject(new Error("Seed dibatalkan."));
      } else if (input === "\r" || input === "\n") {
        process.stdout.write("\n");
        process.stdin.setRawMode(false);
        process.stdin.pause();
        process.stdin.off("data", onData);
        resolve(answer);
      } else if (input === "\u007f" || input === "\b") {
        answer = answer.slice(0, -1);
      } else {
        answer += input;
      }
    };
    process.stdin.on("data", onData);
  });
}

function assertNoError(result, action) {
  if (result.error) {
    throw new Error(`${action} gagal: ${result.error.message}`);
  }
}

const nama = await prompt("Nama admin: ");
const email = await prompt("Email admin: ");
const password = await prompt("Kata sandi admin (tidak ditampilkan): ", true);
if (!nama || !email || password.length < 8) {
  throw new Error("Nama, email, dan kata sandi minimal 8 karakter wajib diisi.");
}

let adminUser;
const created = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { nama }
});

if (created.error) {
  if (!created.error.message.toLowerCase().includes("already")) {
    throw new Error("Akun admin Supabase Auth gagal dibuat.");
  }
  const existing = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  assertNoError(existing, "Pencarian akun admin");
  adminUser = existing.data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
  if (!adminUser) {
    throw new Error("Akun Auth dengan email tersebut tidak ditemukan.");
  }
} else {
  adminUser = created.data.user;
}

const profile = await supabase.from("users").upsert({
  id: adminUser.id,
  nama,
  email: email.toLowerCase(),
  role: "admin",
  aktif: true
});
assertNoError(profile, "Pembuatan profil admin");

assertNoError(
  await supabase.from("coops").upsert({
    id: coopId,
    nama: "Smart Coop Prototipe - Palu",
    lokasi: "Palu",
    kapasitas_ekor: 12,
    jumlah_uji_ekor: 6,
    status: "prototipe",
    zona_waktu: "Asia/Makassar"
  }),
  "Pembuatan kandang contoh"
);

assertNoError(
  await supabase.from("coop_members").upsert({
    user_id: adminUser.id,
    coop_id: coopId,
    peran_di_kandang: "pengelola"
  }),
  "Pemberian akses kandang"
);

assertNoError(
  await supabase.from("devices").upsert({
    id: deviceId,
    coop_id: coopId,
    nama: "ESP32 Prototipe 01",
    jenis: "esp32",
    token_hash: createHash("sha256").update(deviceToken, "utf8").digest("hex"),
    status_online: false
  }),
  "Pendaftaran perangkat contoh"
);

assertNoError(
  await supabase.from("thresholds").upsert(
    {
      coop_id: coopId,
      parameter: "suhu",
      batas_waspada: 32,
      batas_bahaya: 35,
      aksi_aktuator: "tidak_ada",
      aktif: true,
      diperbarui_oleh: adminUser.id
    },
    { onConflict: "coop_id,parameter" }
  ),
  "Pembuatan ambang suhu"
);

console.log("Akun admin Auth dan data awal Smart Coop berhasil disiapkan.");
