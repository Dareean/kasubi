import { z } from 'zod'

// Kontrak payload Bab 8 PRD — dipakai jalur HTTP perangkat dan bridge MQTT.
export const payloadBacaanSchema = z.object({
  device_id: z.string().uuid('device_id wajib berupa UUID perangkat dari tabel devices'),
  dibaca_pada: z.string().optional(),
  suhu_c: z.number().min(-20).max(80).nullable().optional(),
  kelembaban_pct: z.number().min(0).max(100).nullable().optional(),
  suhu_tanah_c: z.number().min(-20).max(80).nullable().optional(),
  gas_nilai: z.number().min(0).max(10000).nullable().optional(),
  kipas_aktif: z.boolean().nullable().optional(),
  pompa_aktif: z.boolean().nullable().optional(),
  rssi_wifi: z.number().int().min(-130).max(0).nullable().optional(),
  aktuator_status: z
    .array(
      z.object({
        aktuator: z.enum(['kipas', 'exhaust', 'pompa']),
        unit: z.number().int().min(1),
        menyala: z.boolean(),
        mode: z.enum(['otomatis', 'manual']).optional(),
      })
    )
    .optional(),
  ack_command_ids: z.array(z.string().uuid()).optional(),
  // Opsi bantu saat simulasi Tahap 1 oleh admin dari dashboard
  lewati_durasi_minimum: z.boolean().optional(),
  langsung_konfirmasi_otomatis: z.boolean().optional(),
})

export const payloadBacaanTanpaDeviceSchema = payloadBacaanSchema.omit({
  device_id: true,
})

export type PayloadBacaan = z.infer<typeof payloadBacaanSchema>
