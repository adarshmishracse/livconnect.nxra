-- V3 enum values. ALTER TYPE ... ADD VALUE cannot be used inside the same transaction that adds it,
-- so these run on their own before 008_v3.sql.
ALTER TYPE membership_status ADD VALUE IF NOT EXISTS 'suspended';
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'other';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'booking';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'payment';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'complaint';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'expense';
