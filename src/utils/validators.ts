import { z } from 'zod';

export const emailSchema = z.string().email('Invalid email address');
export const phoneSchema = z.string().min(10, 'Phone must be at least 10 digits').regex(/^[+\d\s-()]+$/, 'Invalid phone number');
export const passwordSchema = z.string().min(8, 'Password must be at least 8 characters');
export const nameSchema = z.string().min(2, 'Name must be at least 2 characters').max(100);

export const mobileSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-()]/g, ''))
  .refine((v) => /^(\+?91)?[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit mobile number');

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your mobile number or email'),
  password: z.string().min(1, 'Enter your password'),
});

export const registerSchema = z.object({
  full_name: nameSchema,
  phone: mobileSchema,
  email: z.union([z.literal(''), emailSchema]).optional(),
  password: passwordSchema,
  organization_name: z.string().trim().min(2, 'Library name is required'),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const profileSchema = z.object({
  full_name: nameSchema,
  phone: phoneSchema.optional(),
  date_of_birth: z.string().optional(),
  gender: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postal_code: z.string().optional(),
});

export const librarySchema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(20).regex(/^[A-Z0-9_-]+$/, 'Code must be uppercase alphanumeric'),
  address: z.string().min(5),
  contact_email: emailSchema.optional().or(z.literal('')),
  contact_phone: phoneSchema.optional().or(z.literal('')),
  city: z.string().optional(),
  state: z.string().optional(),
  postal_code: z.string().optional(),
  timezone: z.string().optional(),
});

export const branchSchema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(20).regex(/^[A-Z0-9_-]+$/, 'Code must be uppercase alphanumeric'),
  address: z.string().min(5),
  contact_email: emailSchema.optional().or(z.literal('')),
  contact_phone: phoneSchema.optional().or(z.literal('')),
  city: z.string().optional(),
  total_capacity: z.coerce.number().min(1).optional(),
  floor_count: z.coerce.number().min(1).optional(),
});

export const shiftSchema = z.object({
  name: z.string().min(2).max(100),
  start_time: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format (HH:MM)'),
  end_time: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format (HH:MM)'),
  capacity: z.coerce.number().min(1, 'Capacity must be at least 1'),
  applicable_days: z.array(z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'])).min(1, 'Select at least one day'),
  base_fee: z.coerce.number().min(0).optional(),
  color: z.string().optional(),
  description: z.string().optional(),
  is_active: z.boolean().optional(),
  is_overnight: z.boolean().optional(),
});

export const memberSchema = z.object({
  full_name: nameSchema,
  phone: phoneSchema,
  email: emailSchema.optional().or(z.literal('')),
  date_of_birth: z.string().optional(),
  gender: z.enum(['male', 'female', 'other', '']).optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postal_code: z.string().optional(),
  id_type: z.string().optional(),
  id_number: z.string().optional(),
  emergency_contact_name: z.string().optional(),
  emergency_contact_phone: phoneSchema.optional().or(z.literal('')),
  notes: z.string().optional(),
});

export const membershipSchema = z.object({
  shift_template_id: z.string().uuid('Select a shift'),
  plan_id: z.string().uuid().optional(),
  seat_id: z.string().uuid().optional(),
  start_date: z.string().min(1, 'Start date required'),
  end_date: z.string().min(1, 'End date required'),
  fee_amount: z.coerce.number().min(0),
  discount_amount: z.coerce.number().min(0).optional(),
  security_deposit: z.coerce.number().min(0).optional(),
  notes: z.string().optional(),
}).refine((data) => data.end_date >= data.start_date, {
  message: 'End date must be after start date',
  path: ['end_date'],
});

export const paymentSchema = z.object({
  amount: z.coerce.number().min(0.01, 'Amount must be greater than 0'),
  discount_amount: z.coerce.number().min(0).optional(),
  payment_method: z.enum(['cash', 'online', 'card', 'upi', 'bank_transfer']),
  reference_number: z.string().optional(),
  notes: z.string().optional(),
  transaction_type: z.string().min(1),
});

export const seatSchema = z.object({
  seat_number: z.string().min(1, 'Seat number required'),
  label: z.string().optional(),
  floor: z.coerce.number().min(1).optional(),
  row_number: z.string().optional(),
  column_number: z.string().optional(),
  seat_type: z.string().optional(),
  section_id: z.string().uuid().optional(),
  notes: z.string().optional(),
});
