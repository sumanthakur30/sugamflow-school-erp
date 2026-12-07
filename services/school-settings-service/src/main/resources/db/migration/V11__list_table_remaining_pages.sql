-- Phase 8: remaining high-traffic list pages (registry seed; consumers wire sort/pageSize + personalize).

INSERT INTO list_page_registry (
    page_key, module_key, route_path, title, feature_flag,
    default_sort_by, default_sort_dir, default_page_size, supports_export, payload
) VALUES
(
    'students.master',
    'students',
    '/admin/students',
    'Students',
    'FEATURE_STUDENT_MASTER',
    'updatedAt',
    'DESC',
    50,
    TRUE,
    '{"filters":[{"key":"status","visible":true}],"actions":[{"key":"open"},{"key":"edit"},{"key":"export"}]}'::jsonb
),
(
    'students.parents',
    'students',
    '/admin/parents',
    'Parents',
    'FEATURE_STUDENT_MASTER',
    'updatedAt',
    'DESC',
    50,
    FALSE,
    '{"filters":[{"key":"status","visible":true}],"actions":[{"key":"open"},{"key":"invite"}]}'::jsonb
),
(
    'attendance.records',
    'attendance',
    '/admin/attendance',
    'Attendance',
    'FEATURE_ATTENDANCE',
    'updatedAt',
    'DESC',
    50,
    TRUE,
    '{"filters":[{"key":"status","visible":true}],"actions":[{"key":"open"},{"key":"export"}]}'::jsonb
),
(
    'exam.inbox',
    'exam',
    '/admin/exam',
    'Exams',
    'FEATURE_EXAM',
    'updatedAt',
    'DESC',
    50,
    TRUE,
    '{"filters":[{"key":"status","visible":true}],"actions":[{"key":"open"},{"key":"export"}]}'::jsonb
),
(
    'fee.finance',
    'fee',
    '/admin/fee',
    'Fee & Finance',
    'FEATURE_FEE',
    'updatedAt',
    'DESC',
    50,
    TRUE,
    '{"filters":[{"key":"status","visible":true}],"actions":[{"key":"open"},{"key":"export"}]}'::jsonb
),
(
    'staff.payroll',
    'staff',
    '/admin/payroll',
    'Payroll',
    'FEATURE_PAYROLL',
    'updatedAt',
    'DESC',
    50,
    TRUE,
    '{"filters":[{"key":"status","visible":true}],"actions":[{"key":"open"},{"key":"export"}]}'::jsonb
),
(
    'audit.config',
    'security_audit',
    '/admin/audit',
    'Config Audit',
    'FEATURE_AUDIT_LOGS',
    'createdAt',
    'DESC',
    50,
    FALSE,
    '{"filters":[{"key":"entityType","visible":true},{"key":"status","visible":true}],"actions":[{"key":"open"},{"key":"rollback"}]}'::jsonb
);

INSERT INTO list_column_registry (
    page_key, column_key, label_default, data_type, sortable, filterable, sensitive,
    source, form_field_key, default_visible, default_sequence, mandatory, payload
) VALUES
    -- Students master
    ('students.master', 'admissionNo', 'Admission No', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 10, FALSE, '{}'::jsonb),
    ('students.master', 'fullName', 'Student Name', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 20, TRUE, '{}'::jsonb),
    ('students.master', 'classSection', 'Class / Section', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 30, FALSE, '{}'::jsonb),
    ('students.master', 'status', 'Status', 'STATUS', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 40, TRUE, '{"kind":"status"}'::jsonb),
    ('students.master', 'mobile', 'Mobile', 'TEXT', FALSE, TRUE, TRUE, 'ENTITY', NULL, TRUE, 50, FALSE, '{}'::jsonb),
    ('students.master', 'updatedAt', 'Updated', 'DATE', TRUE, FALSE, FALSE, 'ENTITY', NULL, TRUE, 60, FALSE, '{"kind":"updatedAt"}'::jsonb),

    -- Parents
    ('students.parents', 'parent', 'Parent', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 10, TRUE, '{}'::jsonb),
    ('students.parents', 'contact', 'Contact', 'TEXT', FALSE, TRUE, TRUE, 'ENTITY', NULL, TRUE, 20, FALSE, '{}'::jsonb),
    ('students.parents', 'childrenCount', 'Students', 'NUMBER', TRUE, FALSE, FALSE, 'ENTITY', NULL, TRUE, 30, FALSE, '{}'::jsonb),
    ('students.parents', 'status', 'Access', 'STATUS', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 40, TRUE, '{"kind":"status"}'::jsonb),

    -- Attendance records
    ('attendance.records', 'studentName', 'Student', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 10, TRUE, '{}'::jsonb),
    ('attendance.records', 'classSection', 'Class / Section', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 20, FALSE, '{}'::jsonb),
    ('attendance.records', 'date', 'Date', 'DATE', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 30, FALSE, '{}'::jsonb),
    ('attendance.records', 'status', 'Status', 'STATUS', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 40, TRUE, '{"kind":"status"}'::jsonb),
    ('attendance.records', 'updatedAt', 'Updated', 'DATE', TRUE, FALSE, FALSE, 'ENTITY', NULL, TRUE, 50, FALSE, '{"kind":"updatedAt"}'::jsonb),

    -- Exam inbox
    ('exam.inbox', 'title', 'Exam', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 10, TRUE, '{}'::jsonb),
    ('exam.inbox', 'classSection', 'Class / Section', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 20, FALSE, '{}'::jsonb),
    ('exam.inbox', 'status', 'Status', 'STATUS', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 30, TRUE, '{"kind":"status"}'::jsonb),
    ('exam.inbox', 'updatedAt', 'Updated', 'DATE', TRUE, FALSE, FALSE, 'ENTITY', NULL, TRUE, 40, FALSE, '{"kind":"updatedAt"}'::jsonb),

    -- Fee / finance
    ('fee.finance', 'studentName', 'Student', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 10, TRUE, '{}'::jsonb),
    ('fee.finance', 'admissionNo', 'Admission No', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 20, FALSE, '{}'::jsonb),
    ('fee.finance', 'amount', 'Amount', 'NUMBER', TRUE, FALSE, FALSE, 'ENTITY', NULL, TRUE, 30, FALSE, '{}'::jsonb),
    ('fee.finance', 'status', 'Status', 'STATUS', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 40, TRUE, '{"kind":"status"}'::jsonb),
    ('fee.finance', 'updatedAt', 'Updated', 'DATE', TRUE, FALSE, FALSE, 'ENTITY', NULL, TRUE, 50, FALSE, '{"kind":"updatedAt"}'::jsonb),

    -- Payroll
    ('staff.payroll', 'employeeNo', 'Employee No', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 10, FALSE, '{}'::jsonb),
    ('staff.payroll', 'fullName', 'Staff Name', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 20, TRUE, '{}'::jsonb),
    ('staff.payroll', 'period', 'Period', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 30, FALSE, '{}'::jsonb),
    ('staff.payroll', 'status', 'Status', 'STATUS', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 40, TRUE, '{"kind":"status"}'::jsonb),
    ('staff.payroll', 'updatedAt', 'Updated', 'DATE', TRUE, FALSE, FALSE, 'ENTITY', NULL, TRUE, 50, FALSE, '{"kind":"updatedAt"}'::jsonb),

    -- Config audit
    ('audit.config', 'entityType', 'Entity Type', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 10, TRUE, '{}'::jsonb),
    ('audit.config', 'entityKey', 'Entity Key', 'TEXT', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 20, FALSE, '{}'::jsonb),
    ('audit.config', 'status', 'Status', 'STATUS', TRUE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 30, TRUE, '{"kind":"status"}'::jsonb),
    ('audit.config', 'changedBy', 'Changed By', 'TEXT', FALSE, TRUE, FALSE, 'ENTITY', NULL, TRUE, 40, FALSE, '{}'::jsonb),
    ('audit.config', 'createdAt', 'When', 'DATE', TRUE, FALSE, FALSE, 'ENTITY', NULL, TRUE, 50, FALSE, '{}'::jsonb);
