import { z } from 'zod';

export const createReadingSchema = z.object({
  locationId: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Z0-9_-]+$/i, 'locationId must be alphanumeric with hyphens or underscores')
    .transform((val) => val.toUpperCase()),
  timestamp: z
    .string()
    .datetime({ offset: true })
    .optional()
    .transform((val) => (val ? new Date(val).toISOString() : new Date().toISOString())),
  aqi: z.number().finite().min(0).max(500),
  temperature: z.number().finite().min(-40).max(70),
  humidity: z.number().finite().min(0).max(100),
  noise: z.number().finite().min(0).max(160),
  source: z.enum(['SIMULATED', 'MANUAL', 'SENSOR']).default('MANUAL'),
});

export const createLocationSchema = z.object({
  locationId: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Z0-9_-]+$/i, 'locationId must be alphanumeric with hyphens or underscores')
    .transform((val) => val.toUpperCase()),
  name: z.string().trim().min(2).max(100),
  zone: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80).default('Bengaluru'),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  status: z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE']).default('ACTIVE'),
  description: z.string().trim().max(300).optional(),
});

export const updateLocationSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    zone: z.string().trim().min(2).max(80).optional(),
    city: z.string().trim().min(2).max(80).optional(),
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE']).optional(),
    description: z.string().trim().max(300).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updateThresholdsSchema = z
  .object({
    aqiWarning: z.number().finite().min(10).max(400),
    aqiCritical: z.number().finite().min(20).max(500),
    tempMax: z.number().finite().min(15).max(65),
    tempMin: z.number().finite().min(-30).max(30),
    humidityMax: z.number().finite().min(30).max(100),
    humidityMin: z.number().finite().min(0).max(70),
    noiseMax: z.number().finite().min(30).max(140),
  })
  .refine((data) => data.aqiCritical > data.aqiWarning, {
    message: 'aqiCritical must be greater than aqiWarning',
  })
  .refine((data) => data.tempMax > data.tempMin, {
    message: 'tempMax must be greater than tempMin',
  })
  .refine((data) => data.humidityMax > data.humidityMin, {
    message: 'humidityMax must be greater than humidityMin',
  });

export const testAlertSchema = z.object({
  message: z.string().trim().min(3).max(300).optional(),
  locationId: z.string().trim().max(64).optional(),
});
