# Web Kasubi — Peta Sistem & ERD (Mermaid)

Sumber: PRD Web Kasubi v1.1 (Bab 6 Arsitektur, Bab 7 Database). Tidak ada tambahan di luar PRD.
Status: DRAF untuk ditinjau dan disetujui sebelum prototipe UI dan coding.

Catatan batas v1: jalur kontrol (relay → aktuator) ada dalam rancangan PRD, tetapi modul
relay belum ada di daftar alat. Selama relay belum dibeli, pembangunan berfokus ke jalur
monitoring; jalur kontrol dibangun setelah ada keputusan eksplisit.

---

## 1. Peta Sistem

```mermaid
flowchart LR
    subgraph Kandang["Di Kandang"]
        SEN["Sensor: DHT22, DS18B20, seri MQ"]
        ESP["ESP32 DevKit V1"]
        REL["Relay"]
        AKT["Aktuator: exhaust fan 12 inci, pompa air minum"]
        SEN --> ESP
        REL --> AKT
    end

    subgraph Internet["Layanan Online"]
        BRK["Broker MQTT - HiveMQ Cloud (TLS)"]
        API["Backend / API - fungsi server Supabase & Vercel"]
        DB[("Supabase PostgreSQL + Auth + Realtime")]
        BOT["Telegram Bot API"]
    end

    subgraph Pengguna["Pengguna"]
        WEB["Web Dashboard - Next.js di Vercel (PWA)"]
        TG["Telegram peternak & tim"]
        PUB["Publik: halaman umum + form workshop (tanpa login)"]
    end

    ESP -- "telemetri tiap menit (publish)" --> BRK
    BRK --> API
    API -- "simpan bacaan, alarm, ringkasan" --> DB
    DB -- "Realtime" --> WEB
    WEB -- "perintah kontrol (tercatat di control_commands)" --> DB
    DB --> API
    API -- "topik commands" --> BRK
    BRK -- "perintah turun" --> ESP
    ESP --> REL
    ESP -- "ack + status aktuator" --> BRK
    API -- "cek ambang (thresholds): waspada / bahaya" --> BOT
    BOT --> TG
    PUB --> WEB
```

Dua jalur yang tidak boleh tercampur (PRD Bab 6.2):
- Jalur data naik (telemetri): ESP32 → broker → database → dashboard. Hanya membaca.
- Jalur kontrol turun: dashboard (pengguna login) → database mencatat perintah → broker →
  ESP32 → relay → aktuator. Setiap perintah tercatat: siapa, kapan, perintah apa.

Cadangan bila MQTT bermasalah (PRD Bab 6.3): ESP32 kirim HTTP POST ke endpoint API dengan
payload JSON yang sama; perintah diambil dengan polling. Database dan dashboard tidak berubah.

---

## 2. ERD — 12 Tabel

```mermaid
erDiagram
    users ||--o{ coop_members : "anggota dari"
    coops ||--o{ coop_members : "memiliki anggota"
    coops ||--o{ devices : "memiliki perangkat"
    devices ||--o{ sensor_readings : "mengirim bacaan"
    coops ||--o{ sensor_readings : "bacaan per kandang"
    coops ||--o{ actuator_states : "status aktuator"
    coops ||--o{ control_commands : "perintah ke kandang"
    users |o--o{ control_commands : "memerintah (manual)"
    coops ||--o{ thresholds : "aturan ambang"
    users |o--o{ thresholds : "terakhir mengubah"
    coops ||--o{ alerts : "alarm kandang"
    coops ||--o{ production_logs : "catatan produksi"
    users ||--o{ production_logs : "mengisi catatan"
    coops ||--o{ reading_summaries : "ringkasan bacaan"

    users {
        uuid id PK
        text nama
        text email "unik, untuk login Supabase Auth"
        enum role "admin / peternak / viewer"
        text telegram_chat_id "boleh kosong"
        boolean aktif
        timestamptz dibuat_pada
    }
    coop_members {
        uuid user_id PK, FK
        uuid coop_id PK, FK
        enum peran_di_kandang "pengelola / pencatat / pemantau"
        timestamptz dibuat_pada
    }
    coops {
        uuid id PK
        text nama
        text lokasi "boleh kosong"
        integer kapasitas_ekor "prototipe 12"
        integer jumlah_uji_ekor "target SMART goal 6, boleh kosong"
        text ukuran_kandang "boleh kosong"
        enum status "prototipe / pilot / aktif / nonaktif"
        text zona_waktu "default Asia/Makassar"
        timestamptz dibuat_pada
    }
    devices {
        uuid id PK
        uuid coop_id FK
        text nama
        enum jenis "esp32"
        text token_hash "hash token, bukan token asli"
        boolean status_online
        timestamptz terakhir_kirim_pada "boleh kosong"
        text versi_firmware "boleh kosong"
        timestamptz dibuat_pada
    }
    sensor_readings {
        bigint id PK
        uuid device_id FK
        uuid coop_id FK
        numeric suhu_c "DHT22, boleh kosong"
        numeric suhu_tanah_c "DS18B20, boleh kosong"
        numeric kelembaban_pct "boleh kosong"
        numeric gas_nilai "sensor MQ, boleh kosong"
        boolean kipas_aktif "boleh kosong"
        boolean pompa_aktif "boleh kosong"
        timestamptz dibaca_pada "waktu baca di perangkat"
        timestamptz diterima_pada "waktu tiba di server"
    }
    actuator_states {
        uuid id PK
        uuid coop_id FK
        enum jenis_aktuator "kipas / exhaust / pompa"
        integer nomor_unit
        boolean menyala
        enum mode "otomatis / manual"
        timestamptz diperbarui_pada
    }
    control_commands {
        uuid id PK
        uuid coop_id FK
        enum jenis_aktuator "kipas / exhaust / pompa"
        integer nomor_unit
        enum perintah "nyala / mati"
        enum sumber "manual / otomatis"
        uuid oleh_user_id FK "kosong bila otomatis"
        text alasan "aturan pemicu, boleh kosong"
        enum status_kirim "menunggu / terkirim / dikonfirmasi / gagal"
        timestamptz dibuat_pada
        timestamptz dikonfirmasi_pada "boleh kosong"
    }
    thresholds {
        uuid id PK
        uuid coop_id FK
        enum parameter "suhu / kelembaban / gas / offline_perangkat"
        numeric batas_waspada "boleh kosong"
        numeric batas_bahaya "boleh kosong"
        enum aksi_aktuator "kipas / exhaust / pompa / tidak ada"
        integer durasi_min_menit "boleh kosong"
        boolean aktif
        uuid diperbarui_oleh FK "boleh kosong"
        timestamptz diperbarui_pada
    }
    alerts {
        uuid id PK
        uuid coop_id FK
        enum parameter "suhu / kelembaban / gas / offline"
        enum level "waspada / bahaya"
        numeric nilai_saat_kejadian "boleh kosong"
        text pesan
        boolean telegram_terkirim
        timestamptz terkirim_pada "boleh kosong"
        timestamptz selesai_pada "boleh kosong"
        timestamptz dibuat_pada
    }
    production_logs {
        uuid id PK
        uuid coop_id FK
        date tanggal "unik gabungan dengan coop_id"
        integer telur_butir
        integer telur_rusak_butir "boleh kosong"
        integer pakan_gram "boleh kosong"
        integer ayam_sakit_ekor
        integer ayam_mati_ekor
        text catatan "boleh kosong"
        uuid diisi_oleh FK
        timestamptz dibuat_pada
    }
    reading_summaries {
        bigint id PK
        uuid coop_id FK
        enum jenis_periode "jam / hari"
        timestamptz periode_mulai
        numeric suhu_rata2 "boleh kosong"
        numeric suhu_min "boleh kosong"
        numeric suhu_maks "boleh kosong"
        numeric kelembaban_rata2 "boleh kosong"
        numeric gas_rata2 "boleh kosong"
        numeric gas_maks "boleh kosong"
        integer jumlah_bacaan
        integer jumlah_alarm
    }
    workshop_registrations {
        uuid id PK
        text nama
        text kontak_wa
        text asal "boleh kosong"
        boolean sudah_beternak "boleh kosong"
        integer jumlah_ayam_dimiliki "boleh kosong"
        enum status_hadir "terdaftar / hadir / tidak hadir"
        timestamptz terdaftar_pada
    }
```

Catatan sesuai PRD Bab 7:
- workshop_registrations berdiri sendiri, tidak terhubung ke kandang (peserta belum tentu peternak).
- Tabel content_pages OPSIONAL dan tidak dibuat untuk MVP (teks halaman publik ditulis di kode).
- production_summaries TIDAK dibuat: ringkasan produksi dihitung langsung dari production_logs saat ekspor.
- Indeks wajib: sensor_readings (coop_id, dibaca_pada) dan (device_id, dibaca_pada);
  alerts (coop_id, dibuat_pada); production_logs unik (coop_id, tanggal); devices unik (token_hash).
- Retensi: bacaan mentah diringkas ke reading_summaries lalu dibersihkan berkala;
  production_logs, alerts, control_commands, dan ringkasan harian tidak ikut dihapus.
