-- Slice 6: dynamic WhatsApp / notification event + channel catalogs (seed = prior hardcoded lists).
CREATE TABLE IF NOT EXISTS notification_event_catalog (
  event_key VARCHAR(64) PRIMARY KEY,
  label VARCHAR(128) NOT NULL,
  description VARCHAR(255),
  sort_order INT NOT NULL DEFAULT 100,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  meta_template_hint VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notification_channel_catalog (
  channel_key VARCHAR(32) PRIMARY KEY,
  label VARCHAR(128) NOT NULL,
  sort_order INT NOT NULL DEFAULT 100,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO notification_event_catalog (event_key, label, description, sort_order, meta_template_hint)
VALUES
  ('ADMISSION', 'Admission Created', 'New admission / enquiry notifications', 10, 'admission_created'),
  ('ATTENDANCE', 'Attendance', 'Student / staff punch and absence alerts', 20, 'attendance_alert'),
  ('FEES', 'Fee Received', 'Fee payment confirmation', 30, 'fee_received'),
  ('FEE_DEFAULTER', 'Fee Defaulter', 'Outstanding fee reminders', 35, 'fee_defaulter'),
  ('DEMAND_BILL', 'Demand Bill', 'Batch demand bill WhatsApp dispatch', 36, 'demand_bill'),
  ('EXAM', 'Exam', 'Exam schedule and result alerts', 40, NULL),
  ('SALARY', 'Salary', 'Payroll notifications', 50, NULL),
  ('LEAVE', 'Leave', 'Leave request updates', 60, NULL),
  ('TRANSPORT', 'Transport', 'Transport alerts', 70, NULL),
  ('BIRTHDAY', 'Scheduled Birthdays', 'Birthday wishes', 80, 'birthday_wish'),
  ('HOLIDAY', 'Holiday', 'Holiday announcements', 90, NULL),
  ('EMERGENCY', 'Emergency', 'Emergency broadcast', 100, NULL),
  ('LIBRARY', 'Library', 'Library notices', 110, NULL),
  ('HOSTEL', 'Hostel', 'Hostel notices', 120, NULL),
  ('PAYROLL', 'Payroll', 'Payroll cycle notices', 130, NULL),
  ('GATE_PASS', 'Gate Pass', 'Student exit / visitor alerts', 140, 'gate_pass_exit'),
  ('ATTENDANCE_ESCALATION', 'Attendance Escalation', 'Unmarked roster escalation', 150, 'attendance_escalation')
ON CONFLICT (event_key) DO NOTHING;

INSERT INTO notification_channel_catalog (channel_key, label, sort_order)
VALUES
  ('SMS', 'SMS', 10),
  ('WHATSAPP', 'WhatsApp', 20),
  ('EMAIL', 'Email', 30),
  ('PUSH', 'Push', 40),
  ('IN_APP', 'In-app', 50),
  ('VOICE', 'Voice', 60),
  ('TELEGRAM', 'Telegram', 70)
ON CONFLICT (channel_key) DO NOTHING;
