-- Chest and arm circumferences for the weekly check-in. Additive.
ALTER TABLE body_measurements ADD COLUMN chest_cm REAL;
ALTER TABLE body_measurements ADD COLUMN arm_cm REAL;
